import * as vscode from 'vscode';
import { SearchProvider, SearchResponse, SearchResult, SearchAnswer } from './SearchProvider';
import { resolveProviderSettings } from '../settings';

interface BraveWebResult {
    title?: string;
    url?: string;
    description?: string;
    [key: string]: unknown;
}

interface BraveApiSearchResponse {
    web?: { results?: BraveWebResult[] };
    summarizer?: {
        key?: string;
        summary?: string;
        related_summarizers?: Array<{ key?: string }>;
    };
    [key: string]: unknown;
}

/**
 * Brave Search provider implementation.
 * Handles standard search results and AI answers (if available in the response).
 */
export class BraveSearchProvider implements SearchProvider {
    id = 'brave-search';
    name = 'Brave Search';

    async search(query: string, config: vscode.WorkspaceConfiguration): Promise<SearchResponse> {
        const apiKey = config.get<string>('braveSearchApiKey');
        if (!apiKey) {
            throw new Error('Brave Search API key is not configured.');
        }

        const settings = resolveProviderSettings(this.id);

        const url = new URL('https://api.search.brave.com/res/v1/web/search');
        url.searchParams.set('q', query);
        url.searchParams.set('count', settings.resultCount.toString());

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), settings.requestTimeout);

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
                throw new Error(`Brave Search API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json() as BraveApiSearchResponse;
            return this.parseResponse(data);
        } catch (error) {
            clearTimeout(timeoutId);
            if (error instanceof Error && error.name === 'AbortError') {
                throw new Error(`Search request timed out after ${settings.requestTimeout}ms`);
            }
            throw error;
        }
    }

    /**
     * Parses the raw Brave API response into our standardized SearchResponse format.
     * Extracts web search result metadata and AI answers (if available).
     */
    private parseResponse(data: BraveApiSearchResponse): SearchResponse {
        // Parse standard web search result metadata
        const results: SearchResult[] = (data.web?.results || []).map((r) => ({
            title: r.title || '',
            url: r.url || '',
            description: r.description || '',
            rawData: r
        }));

        // Parse AI Answers (if available in the response)
        const answers: SearchAnswer[] = [];
        if (data.summarizer?.key) {
            answers.push({
                question: data.summarizer.key || '',
                answer: data.summarizer.summary || '',
                sources: data.summarizer.related_summarizers?.map((s) => s.key ?? '') || []
            });
        }

        return {
            results,
            answers: answers.length > 0 ? answers : undefined,
            providerName: this.name,
            rawResponse: data
        };
    }
}