import * as vscode from 'vscode';
import { SearchProvider, SearchResponse, SearchAnswer } from './SearchProvider';
import { resolveProviderSettings } from '../settings';

interface BraveApiAnswersResponse {
    choices?: Array<{
        message?: { content?: string };
    }>;
}

/**
 * Brave Answers provider implementation.
 * Handles Brave's AI summary/answer service (requires separate API key).
 */
export class BraveAnswersProvider implements SearchProvider {
    id = 'brave-answers';
    name = 'Brave Answers';

    async search(query: string, config: vscode.WorkspaceConfiguration): Promise<SearchResponse> {
        const apiKey = config.get<string>('braveAnswersApiKey');
        if (!apiKey) {
            throw new Error('Brave Answers API key is not configured.');
        }

        const settings = resolveProviderSettings(this.id);

        const url = 'https://api.search.brave.com/res/v1/chat/completions';

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), settings.requestTimeout);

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
                    messages: [{ role: 'user', content: query }]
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

            const data = await response.json() as BraveApiAnswersResponse;
            return this.parseResponse(data, query);
        } catch (error) {
            clearTimeout(timeoutId);
            if (error instanceof Error && error.name === 'AbortError') {
                throw new Error(`Search request timed out after ${settings.requestTimeout}ms`);
            }
            throw error;
        }
    }

    /**
     * Parses the raw Brave Answers API response into our standardized SearchResponse format.
     * This provider only returns AI answers, no standard web results.
     */
    private parseResponse(data: BraveApiAnswersResponse, question: string): SearchResponse {
        const answers: SearchAnswer[] = [];

        // Chat completions API returns choices array with message content
        const answerText = data.choices?.[0]?.message?.content;
        if (answerText) {
            answers.push({
                question,
                answer: answerText,
                sources: []
            });
        }

        return {
            results: [],
            answers: answers.length > 0 ? answers : undefined,
            providerName: this.name,
            rawResponse: data
        };
    }
}
