import * as vscode from 'vscode';

/**
 * Represents the resolved configuration for a specific search provider.
 */
export interface ResolvedProviderConfig {
    id: string;
    apiKey: string;
    resultCount: number;
    requestTimeout: number;
}

interface ProviderOverrideSettings {
    resultCount?: number;
    requestTimeout?: number;
}

/**
 * A unified resolver and validator for MCP Web Search provider configurations.
 */
export class ConfigurationResolver {
    private readonly config: vscode.WorkspaceConfiguration;

    constructor() {
        this.config = vscode.workspace.getConfiguration('mcpWebSearch');
    }

    /**
     * Resolves the configuration for a given provider ID, including credentials and settings.
     * 
     * @param providerId - The unique identifier for the provider (e.g., 'brave-search').
     * @returns The resolved configuration object.
     * @throws Error if required credentials are missing for the active provider.
     */
    public resolve(providerId: string): ResolvedProviderConfig {
        const apiKey = this.getApiKeyForProvider(providerId);
        const settings = this.resolveSettings(providerId);

        return {
            id: providerId,
            apiKey,
            resultCount: settings.resultCount,
            requestTimeout: settings.requestTimeout
        };
    }

    /**
     * Validates that the active provider has its required API key configured.
     * 
     * @param activeProviderId - The ID of the currently active provider.
     * @throws Error if the API key is missing or empty.
     */
    public validateActiveProvider(activeProviderId: string): void {
        const apiKey = this.getApiKeyForProvider(activeProviderId);
        if (!apiKey) {
            throw new Error(`Missing API key for active provider: ${activeProviderId}`);
        }
    }

    /**
     * Retrieves the appropriate API key based on the provider ID.
     */
    private getApiKeyForProvider(providerId: string): string {
        if (providerId === 'brave-search') {
            return this.config.get<string>('braveSearchApiKey') || '';
        }
        if (providerId === 'brave-answers') {
            return this.config.get<string>('braveAnswersApiKey') || '';
        }
        // Future providers will be handled here
        return '';
    }

    /**
     * Resolves provider-specific settings, merging them with global defaults.
     */
    private resolveSettings(providerId: string) {
        const defaults = {
            resultCount: this.config.get<number>('resultCount') || 10,
            requestTimeout: this.config.get<number>('requestTimeout') || 10000,
        };

        const overrides = this.config.get<Record<string, ProviderOverrideSettings>>('providerOverrides') || {};
        const providerOverrides = overrides[providerId] || {};

        return {
            resultCount: providerOverrides.resultCount ?? defaults.resultCount,
            requestTimeout: providerOverrides.requestTimeout ?? defaults.requestTimeout,
        };
    }
}
