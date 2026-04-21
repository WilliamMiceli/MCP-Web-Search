import * as assert from 'node:assert';
import * as vscode from 'vscode';

suite('Extension Test Suite', () => {
	vscode.window.showInformationMessage('Start all tests.');

	test('Extension should be present', () => {
		const extension = vscode.extensions.getExtension('williammiceli.mcp-web-search');
		assert.ok(extension, 'Extension is not installed');
	});

	test('Extension should activate', async () => {
		const extension = vscode.extensions.getExtension('williammiceli.mcp-web-search');
		assert.ok(extension, 'Extension not found');
		
		await extension.activate();
		assert.ok(extension.isActive, 'Extension did not activate');
	});

	test('Search command should be registered', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('mcpWebSearch.search'), 'Search command not registered');
		assert.ok(commands.includes('mcpWebSearch.searchRecent'), 'Recent search command not registered');
		assert.ok(commands.includes('mcpWebSearch.clearHistory'), 'Clear history command not registered');
	});

	test('Configuration should be available', () => {
		const config = vscode.workspace.getConfiguration('mcpWebSearch');
		assert.strictEqual(config.get('activeProvider'), 'brave-search');
		assert.strictEqual(config.get('resultCount'), 10);
		assert.strictEqual(config.get('requestTimeout'), 10000);
		assert.strictEqual(config.get('maxHistorySize'), 10);
	});

	test('Brave Search should return real results', async function() {
		// Skip if no API key is provided (local development)
		const apiKey = process.env.BRAVE_SEARCH_API_KEY;
		if (!apiKey) {
			this.skip();
			return;
		}

		// Configure the API key
		const config = vscode.workspace.getConfiguration('mcpWebSearch');
		await config.update('braveSearchApiKey', apiKey, vscode.ConfigurationTarget.Global);

		// Import the provider directly to test it
		const { getProviderById } = await import('../../providers/index.js');
		const provider = getProviderById('brave-search');
		assert.ok(provider, 'Brave Search provider not found');

		// Perform a real search
		const response = await provider.search('TypeScript programming language', config);
		
		// Verify we got results
		assert.ok(response.results.length > 0, 'Expected at least one search result');
		
		// Verify result structure
		const firstResult = response.results[0];
		assert.ok(firstResult.title, 'Result should have a title');
		assert.ok(firstResult.url, 'Result should have a URL');
		assert.ok(firstResult.url.startsWith('http'), 'Result URL should be valid');
		assert.ok(firstResult.description, 'Result should have a description');
	});
});
