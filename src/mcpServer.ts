/**
 * MCP Server entry point - runs as a stdio server.
 * This file is executed by VS Code when the MCP server is started.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { version: SERVER_VERSION } = JSON.parse(
    readFileSync(join(__dirname, '..', 'package.json'), 'utf-8')
) as { version: string };

// Environment variables passed from the extension
const BRAVE_SEARCH_API_KEY = process.env.BRAVE_SEARCH_API_KEY || '';
const BRAVE_ANSWERS_API_KEY = process.env.BRAVE_ANSWERS_API_KEY || '';
const RESULT_COUNT = Number.parseInt(process.env.RESULT_COUNT || '10', 10);
const REQUEST_TIMEOUT = Number.parseInt(process.env.REQUEST_TIMEOUT || '10000', 10);

interface BraveSearchData {
    web?: {
        results?: Array<{ title?: string; url?: string; description?: string }>;
    };
}

interface BraveAnswersData {
    choices?: Array<{ message?: { content?: string } }>;
}

async function performBraveSearch(query: string, apiKey: string, endpoint: string): Promise<BraveSearchData> {
    const url = new URL(`https://api.search.brave.com/res/v1/${endpoint}/search`);
    url.searchParams.set('q', query);
    if (endpoint === 'web') {
        url.searchParams.set('count', RESULT_COUNT.toString());
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        const response = await fetch(url.toString(), {
            headers: {
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip',
                'X-Subscription-Token': apiKey
            },
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.status === 429) {
            throw new Error('Rate limit exceeded. Please try again later.');
        }
        if (response.status === 401) {
            throw new Error('Invalid API key. Please check your settings.');
        }
        if (response.status === 403) {
            throw new Error('Access forbidden. Check your API key permissions.');
        }
        if (!response.ok) {
            throw new Error(`Brave API error: ${response.status} ${response.statusText}`);
        }

        return await response.json() as BraveSearchData;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error(`Request timed out after ${REQUEST_TIMEOUT}ms`);
        }
        throw error;
    }
}

async function performBraveAnswer(question: string, apiKey: string): Promise<BraveAnswersData> {
    const url = 'https://api.search.brave.com/res/v1/chat/completions';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip',
                'Content-Type': 'application/json',
                'X-Subscription-Token': apiKey
            },
            body: JSON.stringify({
                stream: false,
                messages: [{ role: 'user', content: question }]
            }),
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.status === 429) {
            throw new Error('Rate limit exceeded. Please try again later.');
        }
        if (response.status === 401) {
            throw new Error('Invalid API key. Please check your settings.');
        }
        if (response.status === 403) {
            throw new Error('Access forbidden. Check your API key permissions.');
        }
        if (!response.ok) {
            throw new Error(`Brave Answers API error: ${response.status} ${response.statusText}`);
        }

        return await response.json() as BraveAnswersData;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error(`Request timed out after ${REQUEST_TIMEOUT}ms`);
        }
        throw error;
    }
}

async function main() {
    const server = new McpServer({
        name: 'web-search',
        version: SERVER_VERSION
    });

    // Tool 1: search_web
    server.registerTool(
        'search_web',
        {
            description: 'Search the web and return a list of relevant pages with titles, URLs, and descriptions. Use this when the user needs to find resources, browse options, or explore topics.',
            inputSchema: {
                query: z.string().describe('The search query')
            }
        },
        async ({ query }) => {
            try {
                if (!BRAVE_SEARCH_API_KEY) {
                    return {
                        content: [{ type: 'text', text: 'Error: Brave Search API key is not configured.' }],
                        isError: true
                    };
                }

                const data = await performBraveSearch(query, BRAVE_SEARCH_API_KEY, 'web');
                const results = data.web?.results || [];

                if (results.length === 0) {
                    return {
                        content: [{ type: 'text', text: 'No web results found for this query.' }]
                    };
                }

                const formattedResults = results.map((r, i: number) =>
                    `${i + 1}. **${r.title}**\n   URL: ${r.url}\n   ${r.description}`
                ).join('\n\n');

                return {
                    content: [{
                        type: 'text',
                        text: `Found ${results.length} results for "${query}":\n\n${formattedResults}`
                    }]
                };
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                return {
                    content: [{ type: 'text', text: `Search failed: ${message}` }],
                    isError: true
                };
            }
        }
    );

    // Tool 2: answer_question
    server.registerTool(
        'answer_question',
        {
            description: 'Get a direct, AI-generated answer to a question based on current web information. Use this when the user asks a specific question and wants a concise answer rather than a list of links.',
            inputSchema: {
                question: z.string().describe('The question to answer')
            }
        },
        async ({ question }) => {
            try {
                // Use the dedicated Brave Answers API
                if (BRAVE_ANSWERS_API_KEY) {
                    const data = await performBraveAnswer(question, BRAVE_ANSWERS_API_KEY);
                    
                    const answerText = data.choices?.[0]?.message?.content;
                    if (answerText) {
                        return { content: [{ type: 'text', text: answerText }] };
                    }
                }

                return {
                    content: [{ type: 'text', text: 'No direct answer available for this question. Try using search_web instead.' }]
                };
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                return {
                    content: [{ type: 'text', text: `Failed to get answer: ${message}` }],
                    isError: true
                };
            }
        }
    );

    const transport = new StdioServerTransport();
    await server.connect(transport);
}

main().catch(console.error);
