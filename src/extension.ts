import * as vscode from 'vscode';
import { randomBytes } from 'crypto';

import { getProviderById } from './providers';
import { SearchResponse } from './providers/SearchProvider';
import { resolveProviderSettings } from './settings';
import { ConfigurationResolver } from './configurationResolver';

// Output channel for logging extension activity.
let outputChannel: vscode.OutputChannel;

// Reuse a single webview panel for search results
let searchResultsPanel: vscode.WebviewPanel | undefined;

// Search history constants
const HISTORY_KEY = 'searchHistory';

/**
 * This function is called when the extension is activated.
 * 
 * @param context - An ExtensionContext object that contains runtime state and utilities.
 */
export function activate(context: vscode.ExtensionContext) {
    // Create an output channel for logging. 
    outputChannel = vscode.window.createOutputChannel('MCP Web Search');
    
    // Add the output channel to context.subscriptions so it gets disposed when the extension deactivates.
    context.subscriptions.push(outputChannel);
    
    // Log activation message
    outputChannel.appendLine('MCP Web Search extension is now active!');
    vscode.window.showInformationMessage('MCP Web Search extension is now active!');

    // Register the main search command
    const searchDisposable = vscode.commands.registerCommand('mcpWebSearch.search', async () => {
        await executeSearch(context);
    });

    // Register the recent search command
    const recentSearchDisposable = vscode.commands.registerCommand('mcpWebSearch.searchRecent', async () => {
        await executeRecentSearch(context);
    });

    // Register the clear history command
    const clearHistoryDisposable = vscode.commands.registerCommand('mcpWebSearch.clearHistory', async () => {
        await context.globalState.update(HISTORY_KEY, []);
        vscode.window.showInformationMessage('Search history cleared');
    });

    // Add all disposables to the context so they are cleaned up automatically.
    context.subscriptions.push(searchDisposable, recentSearchDisposable, clearHistoryDisposable);

    // Register the MCP server definition provider
    const mcpProviderDisposable = registerMcpServerProvider(context);
    context.subscriptions.push(mcpProviderDisposable);
}

/**
 * Registers the MCP server definition provider.
 * This exposes the search_web and answer_question tools to VS Code's language model.
 */
function registerMcpServerProvider(context: vscode.ExtensionContext): vscode.Disposable {
    const didChangeEmitter = new vscode.EventEmitter<void>();

    return vscode.lm.registerMcpServerDefinitionProvider('mcpWebSearch.provider', {
        onDidChangeMcpServerDefinitions: didChangeEmitter.event,

        provideMcpServerDefinitions: async () => {
            const config = vscode.workspace.getConfiguration('mcpWebSearch');
            const activeProviderId = config.get<string>('activeProvider') || 'brave-search';
            const resolver = new ConfigurationResolver();

            try {
                resolver.validateActiveProvider(activeProviderId);
                const resolvedConfig = resolver.resolve(activeProviderId);

                const serverDef = new vscode.McpStdioServerDefinition(
                    'WebSearch',
                    process.execPath,
                    [context.asAbsolutePath('out/mcpServer.js')],
                    {
                        BRAVE_SEARCH_API_KEY: activeProviderId === 'brave-search' ? resolvedConfig.apiKey : '',
                        BRAVE_ANSWERS_API_KEY: activeProviderId === 'brave-answers' ? resolvedConfig.apiKey : '',
                        RESULT_COUNT: resolvedConfig.resultCount.toString(),
                    REQUEST_TIMEOUT: resolvedConfig.requestTimeout.toString()
                    },
                    context.extension.packageJSON.version
                );

                return [serverDef];
            } catch (error) {
                outputChannel.appendLine(`[ERROR] Failed to provide MCP server definitions: ${error instanceof Error ? error.message : String(error)}`);
                return [];
            }
        },

        resolveMcpServerDefinition: async (server: vscode.McpServerDefinition) => {
            try {
                // Update environment variables with latest settings
                const config = vscode.workspace.getConfiguration('mcpWebSearch');
                const activeProviderId = config.get<string>('activeProvider') || 'brave-search';
                const resolver = new ConfigurationResolver();
                const resolvedConfig = resolver.resolve(activeProviderId);

                if (server instanceof vscode.McpStdioServerDefinition) {
                    server.env = {
                        BRAVE_SEARCH_API_KEY: activeProviderId === 'brave-search' ? resolvedConfig.apiKey : '',
                        BRAVE_ANSWERS_API_KEY: activeProviderId === 'brave-answers' ? resolvedConfig.apiKey : '',
                        RESULT_COUNT: resolvedConfig.resultCount.toString(),
                        REQUEST_TIMEOUT: resolvedConfig.requestTimeout.toString()
                    };
                }

                return server;
            } catch (error) {
                outputChannel.appendLine(`[ERROR] Failed to resolve MCP server definition: ${error instanceof Error ? error.message : String(error)}`);
                return server;
            }
        }
    });
}

/**
 * Executes a web search using the configured search provider.
 * 
 * @param context - The extension context for accessing global state.
 * @param initialQuery - Optional query string to skip the input prompt.
 */
async function executeSearch(context: vscode.ExtensionContext, initialQuery?: string) {
    // Get configuration settings
    const config = vscode.workspace.getConfiguration('mcpWebSearch');
    
    // Get the selected provider
    const providerId = config.get<string>('activeProvider') || 'brave-search';
    const provider = getProviderById(providerId);
    
    if (!provider) {
        vscode.window.showErrorMessage(`Search provider "${providerId}" not found.`);
        return;
    }

    // Ask user for search query or use provided query
    let query = initialQuery;
    if (!query) {
        query = await vscode.window.showInputBox({
            prompt: `Search with ${provider.name}`,
            placeHolder: 'What would you like to search for?'
        });
    }

    if (!query) {
        return;
    }

    // Execute search with progress notification
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `Searching with ${provider.name}...`,
        cancellable: false
    }, async (progress) => {
        try {
            progress.report({ message: "Fetching results..." });
            outputChannel.appendLine(`[${provider.name}] Searching for: ${query}`);
            
            // Call the provider's search method
            const response = await provider.search(query, config);
            
            progress.report({ message: "Displaying results..." });
            await showSearchResults(response, query);
            
            // Save to history
            await saveToHistory(context, query);
            
            outputChannel.appendLine(`[${provider.name}] Found ${response.results.length} results`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            outputChannel.appendLine(`[${provider.name}] Search failed: ${message}`);
            vscode.window.showErrorMessage(`Search failed: ${message}`);
        }
    });
}

/**
 * Shows a quick pick UI with recent search history.
 * 
 * @param context - The extension context for accessing global state.
 */
async function executeRecentSearch(context: vscode.ExtensionContext) {
    const config = vscode.workspace.getConfiguration('mcpWebSearch');
    const providerId = config.get<string>('activeProvider') || 'brave-search';
    const provider = getProviderById(providerId);
    
    if (!provider) {
        vscode.window.showErrorMessage(`Search provider "${providerId}" not found.`);
        return;
    }

    // Get search history from global state
    const history = context.globalState.get<string[]>(HISTORY_KEY) || [];
    
    if (history.length === 0) {
        vscode.window.showInformationMessage('No recent searches. Use "Search Web" first.');
        return;
    }

    // Create a QuickPick UI element
    const quickPick = vscode.window.createQuickPick();
    quickPick.items = history.map(q => ({ label: q }));
    quickPick.placeholder = `Select a recent search or type a new one...`;
    quickPick.title = `Recent Searches (${provider.name})`;
    quickPick.canSelectMany = false;
    quickPick.matchOnDescription = true;

    // Handle item selection
    quickPick.onDidAccept(async () => {
        const selected = quickPick.selectedItems[0]?.label;
        quickPick.hide();
        if (selected) {
            await executeSearch(context, selected);
        }
    });

    // Filter items as user types
    quickPick.onDidChangeValue(() => {
        if (quickPick.value.length > 0) {
            quickPick.items = [
                { label: `Search: "${quickPick.value}"`, description: "New search" },
                ...history.filter(h => h.toLowerCase().includes(quickPick.value.toLowerCase()))
                    .map(q => ({ label: q }))
            ];
        } else {
            quickPick.items = history.map(q => ({ label: q }));
        }
    });

    quickPick.onDidHide(() => quickPick.dispose());
    quickPick.show();
}

/**
 * Saves a search query to the extension's global state history.
 * 
 * @param context - The extension context.
 * @param query - The search query to save.
 */
async function saveToHistory(context: vscode.ExtensionContext, query: string) {
    const config = vscode.workspace.getConfiguration('mcpWebSearch');
    const providerId = config.get<string>('activeProvider') || 'brave-search';
    const settings = resolveProviderSettings(providerId);
    
    const history = context.globalState.get<string[]>(HISTORY_KEY) || [];
    
    // Remove if already exists (to move to front)
    const filtered = history.filter(h => h !== query);
    
    // Add to front and limit size
    const updated = [query, ...filtered].slice(0, settings.maxHistorySize);
    
    await context.globalState.update(HISTORY_KEY, updated);
}

/**
 * Displays search results in a VS Code webview panel.
 * 
 * @param response - The standardized search response from the provider.
 * @param query - The original search query.
 */
async function showSearchResults(response: SearchResponse, query: string) {
    if (searchResultsPanel) {
        searchResultsPanel.title = `${response.providerName}: ${query}`;
        searchResultsPanel.reveal(vscode.ViewColumn.One);
    } else {
        searchResultsPanel = vscode.window.createWebviewPanel(
            'searchResults',
            `${response.providerName}: ${query}`,
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );
        searchResultsPanel.onDidDispose(() => {
            searchResultsPanel = undefined;
        });
    }
    searchResultsPanel.webview.html = getWebviewContent(response, query, searchResultsPanel.webview);
}

/**
 * Extracts unparsed data from the raw provider response.
 * This helps with debugging by showing any data that wasn't mapped to standard results.
 * 
 * @param response - The standardized search response.
 * @returns Object containing any unparsed data from the raw response.
 */
function getUnparsedData(response: SearchResponse): Record<string, unknown> {
    const raw = response.rawResponse as Record<string, unknown> | undefined;
    if (!raw) {
        return { note: "No raw response data available." };
    }

    // Filter out keys that we've already parsed and displayed
    const parsedKeys = new Set(['web', 'summarizer']);
    const unparsed: Record<string, unknown> = {};

    for (const key of Object.keys(raw)) {
        if (!parsedKeys.has(key)) {
            unparsed[key] = raw[key];
        }
    }

    // Also include unparsed data within the 'web' section if present
    if (raw['web']) {
        const webParsedKeys = new Set(['results']);
        const unparsedWeb: Record<string, unknown> = {};
        const rawWeb = raw['web'] as Record<string, unknown>;
        for (const key of Object.keys(rawWeb)) {
            if (!webParsedKeys.has(key)) {
                unparsedWeb[key] = rawWeb[key];
            }
        }
        if (Object.keys(unparsedWeb).length > 0) {
            unparsed['web (unparsed)'] = unparsedWeb;
        }
    }

    if (Object.keys(unparsed).length === 0) {
        return { note: "All response data has been parsed and displayed." };
    }

    return unparsed;
}

/**
 * Generates a cryptographically random nonce for Content Security Policy.
 * 
 * @returns A random string used as a nonce.
 */
function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function sanitizeUrl(url: string): string {
    try {
        const parsed = new URL(url);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return escapeHtml(url);
        }
    } catch {
        // invalid URL
    }
    return '#';
}

function getNonce(): string {
    return randomBytes(16).toString('hex');
}

/**
 * Generates the HTML content for the search results webview.
 * Includes Content Security Policy (CSP) for security.
 * Handles both standard results and AI "Answers".
 * 
 * @param response - The standardized search response.
 * @param query - The original search query.
 * @param webview - The VS Code webview object (used for CSP source).
 * @returns HTML string to render in the webview.
 */
function getWebviewContent(response: SearchResponse, query: string, webview: vscode.Webview): string {
    const { results, answers, providerName } = response;
    const nonce = getNonce();
    
    // Template literals (backticks) allow multi-line strings and variable interpolation with `${}`.
    return `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <!-- Content Security Policy: Restricts what resources can be loaded -->
            <meta http-equiv="Content-Security-Policy" 
                  content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src https: data:;">
            <title>${escapeHtml(providerName)} Results</title>
            <style>
                /* CSS Variables for theming */
                :root {
                    --bg-color: #ffffff;
                    --text-color: #333333;
                    --link-color: #0066cc;
                    --url-color: #006622;
                    --snippet-color: #545454;
                    --border-color: #e0e0e0;
                    --hover-bg: #f5f5f5;
                    --answer-bg: #f0f7ff;
                    --answer-border: #0066cc;
                }
                
                /* Dark mode support using media query */
                @media (prefers-color-scheme: dark) {
                    :root {
                        --bg-color: #1e1e1e;
                        --text-color: #d4d4d4;
                        --link-color: #3794ff;
                        --url-color: #6a9955;
                        --snippet-color: #a0a0a0;
                        --border-color: #404040;
                        --hover-bg: #2a2d2e;
                        --answer-bg: #1a2a3a;
                        --answer-border: #3794ff;
                    }
                }
                
                body { 
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
                    margin: 20px; 
                    background-color: var(--bg-color);
                    color: var(--text-color);
                }
                
                .answer {
                    background-color: var(--answer-bg);
                    border-left: 4px solid var(--answer-border);
                    padding: 15px;
                    margin-bottom: 25px;
                    border-radius: 4px;
                }
                
                .answer h3 {
                    margin: 0 0 10px 0;
                    color: var(--answer-border);
                }
                
                .answer p {
                    margin: 0;
                    line-height: 1.6;
                }
                
                .result { 
                    margin-bottom: 20px; 
                    padding: 15px; 
                    border-bottom: 1px solid var(--border-color);
                    transition: background-color 0.2s;
                }
                
                .result:hover {
                    background-color: var(--hover-bg);
                }
                
                .result h3 { 
                    margin: 0 0 5px 0; 
                }
                
                .result a { 
                    color: var(--link-color); 
                    text-decoration: none; 
                }
                
                .result a:hover { 
                    text-decoration: underline; 
                }
                
                .result .url { 
                    color: var(--url-color); 
                    font-size: 0.9em; 
                    margin-bottom: 5px; 
                }
                
                .result .snippet { 
                    color: var(--snippet-color); 
                    line-height: 1.5; 
                }
                
                .result-debug {
                    margin-top: 10px;
                }
                
                .result-debug summary {
                    cursor: pointer;
                    color: var(--snippet-color);
                    font-size: 0.85em;
                    padding: 5px 10px;
                    background-color: var(--hover-bg);
                    border-radius: 4px;
                    user-select: none;
                }
                
                .result-debug summary:hover {
                    background-color: var(--border-color);
                }
                
                .result-debug pre {
                    background-color: var(--hover-bg);
                    padding: 10px;
                    border-radius: 4px;
                    overflow-x: auto;
                    font-size: 0.8em;
                    line-height: 1.4;
                    margin-top: 5px;
                    border: 1px solid var(--border-color);
                }
                
                .no-results { 
                    text-align: center; 
                    color: var(--snippet-color); 
                    padding: 40px; 
                }
                
                .header { 
                    text-align: center; 
                    margin-bottom: 30px; 
                }
                
                .header h1 { 
                    color: var(--text-color); 
                }
                
                .stats {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 10px 0;
                    border-bottom: 2px solid var(--border-color);
                    margin-bottom: 20px;
                }
                
                .debug-section {
                    margin-top: 40px;
                    border-top: 2px solid var(--border-color);
                    padding-top: 20px;
                }
                
                .debug-section summary {
                    cursor: pointer;
                    color: var(--snippet-color);
                    font-weight: bold;
                    padding: 10px;
                    background-color: var(--hover-bg);
                    border-radius: 4px;
                    user-select: none;
                }
                
                .debug-section summary:hover {
                    background-color: var(--border-color);
                }
                
                .debug-section pre {
                    background-color: var(--hover-bg);
                    padding: 15px;
                    border-radius: 4px;
                    overflow-x: auto;
                    font-size: 0.85em;
                    line-height: 1.4;
                    margin-top: 10px;
                    border: 1px solid var(--border-color);
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${escapeHtml(providerName)} Results</h1>
            </div>
            
            <div class="stats">
                <p>Query: "${escapeHtml(query)}"</p>
                <p>Found ${results.length} results</p>
            </div>
            
            ${answers && answers.length > 0 ? answers.map(a => `
                <div class="answer">
                    <h3>💡 ${escapeHtml(a.question)}</h3>
                    <p>${escapeHtml(a.answer)}</p>
                    ${a.sources && a.sources.length > 0 ? `
                        <details class="result-debug">
                            <summary>🔧 Debug: Answer Sources</summary>
                            <pre>${escapeHtml(JSON.stringify(a.sources, null, 2))}</pre>
                        </details>
                    ` : ''}
                </div>
            `).join('') : ''}
            
            ${results.length > 0 ? results.map(r => `
                <div class="result">
                    <h3><a href="${sanitizeUrl(r.url)}" target="_blank">${escapeHtml(r.title)}</a></h3>
                    <div class="url">${escapeHtml(r.url)}</div>
                    <div class="snippet">${escapeHtml(r.description)}</div>
                    ${r.rawData ? `
                        <details class="result-debug">
                            <summary>🔧 Debug: Result Data</summary>
                            <pre>${escapeHtml(JSON.stringify(r.rawData, null, 2))}</pre>
                        </details>
                    ` : ''}
                </div>
            `).join('') : `
                <div class="no-results">
                    <p>No results found for your query.</p>
                </div>
            `}
            
            <details class="debug-section">
                <summary>🔧 Debug: Unparsed Response Data</summary>
                <pre>${escapeHtml(JSON.stringify(getUnparsedData(response), null, 2))}</pre>
            </details>
            
            <script nonce="${nonce}">
                // Add click tracking
                document.querySelectorAll('.result a').forEach(link => {
                    link.addEventListener('click', (e) => {
                        console.log('Opening:', e.target.href);
                    });
                });
            </script>
        </body>
        </html>
    `;
}

/**
 * Called when the extension is deactivated (e.g., VS Code closes or extension is disabled).
 * Use this to clean up resources like output channels, timers, or file watchers.
 */
export function deactivate() {
    // Optional chaining `?.` safely calls dispose only if outputChannel exists.
    outputChannel?.dispose();
}