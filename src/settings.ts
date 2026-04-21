import * as vscode from 'vscode';

/**
 * Settings that can be overridden per-provider.
 */
export interface ProviderSettings {
    resultCount: number;
    requestTimeout: number;
    maxHistorySize: number;
}

/**
 * Resolves settings for a specific provider, applying any provider-specific overrides.
 * 
 * @param providerId - The provider ID (e.g., 'brave', 'brave-answers').
 * @returns The resolved settings with overrides applied.
 */
export function resolveProviderSettings(providerId: string): ProviderSettings {
    const config = vscode.workspace.getConfiguration('mcpWebSearch');
    
    // Get global defaults
    const defaults: ProviderSettings = {
        resultCount: config.get<number>('resultCount') || 10,
        requestTimeout: config.get<number>('requestTimeout') || 10000,
        maxHistorySize: config.get<number>('maxHistorySize') || 10
    };

    // Get provider-specific overrides
    const overrides = config.get<Record<string, Partial<ProviderSettings>>>('providerOverrides') || {};
    const providerOverrides = overrides[providerId] || {};

    // Merge overrides with defaults
    return {
        resultCount: providerOverrides.resultCount ?? defaults.resultCount,
        requestTimeout: providerOverrides.requestTimeout ?? defaults.requestTimeout,
        maxHistorySize: providerOverrides.maxHistorySize ?? defaults.maxHistorySize
    };
}
