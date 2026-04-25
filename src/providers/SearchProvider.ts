import * as vscode from 'vscode';

/**
 * Represents extracted metadata from a search result.
 * This is not the raw webpage content, but rather the title, URL, and snippet/description
 * that search engines extract and display in their results.
 */
export interface SearchResult {
    title: string;
    url: string;
    description: string;
    /**
     * Raw data for this specific result from the provider (useful for debugging).
     */
    rawData?: unknown;
}

/**
 * Represents an AI-generated answer or summary from a search provider.
 */
export interface SearchAnswer {
    question: string;
    answer: string;
    sources?: string[];
}

/**
 * The complete standardized response from a search provider.
 */
export interface SearchResponse {
    results: SearchResult[];
    answers?: SearchAnswer[];
    providerName: string;
    /**
     * Raw response data from the provider (useful for debugging).
     */
    rawResponse?: unknown;
}

/**
 * Interface that all search providers must implement.
 * This allows the extension to support multiple providers (Brave, SearXNG, etc.)
 * without changing the core extension logic.
 */
export interface SearchProvider {
    /**
     * Unique identifier for the provider (e.g., 'brave', 'searxng').
     */
    id: string;

    /**
     * Human-readable name for the provider (e.g., 'Brave Search').
     */
    name: string;

    /**
     * Performs a search query.
     * 
     * @param query - The search query string.
     * @param config - VS Code workspace configuration for provider-specific settings.
     * @returns A promise resolving to a SearchResponse.
     */
    search(query: string, config: vscode.WorkspaceConfiguration): Promise<SearchResponse>;
}