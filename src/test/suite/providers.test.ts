import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { getProviderById, getAvailableProviders, PROVIDER_REGISTRY } from '../../providers';

suite('Providers Test Suite', () => {
	test('PROVIDER_REGISTRY should contain at least two providers', () => {
		assert.ok(PROVIDER_REGISTRY.length >= 2, 'Registry should have at least 2 providers');
	});

	test('getAvailableProviders should return providers with id and name', () => {
		const providers = getAvailableProviders();
		assert.ok(providers.length >= 2, 'Should return at least 2 providers');
		for (const p of providers) {
			assert.ok(p.id, 'Each provider should have an id');
			assert.ok(p.name, 'Each provider should have a name');
		}
	});

	test('getProviderById should return brave-search with correct properties', () => {
		const provider = getProviderById('brave-search');
		assert.ok(provider, 'brave-search provider should exist');
		assert.strictEqual(provider!.id, 'brave-search');
		assert.strictEqual(provider!.name, 'Brave Search');
		assert.strictEqual(typeof provider!.search, 'function');
	});

	test('getProviderById should return brave-answers with correct properties', () => {
		const provider = getProviderById('brave-answers');
		assert.ok(provider, 'brave-answers provider should exist');
		assert.strictEqual(provider!.id, 'brave-answers');
		assert.strictEqual(provider!.name, 'Brave Answers');
		assert.strictEqual(typeof provider!.search, 'function');
	});

	test('getProviderById should return undefined for unknown provider', () => {
		const provider = getProviderById('nonexistent-provider');
		assert.strictEqual(provider, undefined);
	});

	test('getAvailableProviders should include brave-search and brave-answers', () => {
		const providers = getAvailableProviders();
		const ids = providers.map(p => p.id);
		assert.ok(ids.includes('brave-search'), 'brave-search should be in the list');
		assert.ok(ids.includes('brave-answers'), 'brave-answers should be in the list');
	});

	test('BraveSearchProvider should reject when API key is not configured', async () => {
		const provider = getProviderById('brave-search');
		assert.ok(provider, 'Provider should exist');

		const mockConfig = {
			get: (key: string) => key === 'braveSearchApiKey' ? '' : undefined
		} as unknown as vscode.WorkspaceConfiguration;

		await assert.rejects(
			() => provider!.search('test query', mockConfig),
			(err: Error) => {
				assert.ok(err.message.includes('API key'), `Expected error about API key, got: ${err.message}`);
				return true;
			}
		);
	});

	test('BraveAnswersProvider should reject when API key is not configured', async () => {
		const provider = getProviderById('brave-answers');
		assert.ok(provider, 'Provider should exist');

		const mockConfig = {
			get: (key: string) => key === 'braveAnswersApiKey' ? '' : undefined
		} as unknown as vscode.WorkspaceConfiguration;

		await assert.rejects(
			() => provider!.search('test query', mockConfig),
			(err: Error) => {
				assert.ok(err.message.includes('API key'), `Expected error about API key, got: ${err.message}`);
				return true;
			}
		);
	});

	test('Brave Answers should return a real answer with API key', async function() {
		const apiKey = process.env.BRAVE_ANSWERS_API_KEY;
		if (!apiKey) {
			this.skip();
			return;
		}

		const provider = getProviderById('brave-answers');
		assert.ok(provider, 'Provider should exist');

		const mockConfig = {
			get: (key: string) => key === 'braveAnswersApiKey' ? apiKey : undefined
		} as unknown as vscode.WorkspaceConfiguration;

		const response = await provider!.search('What is TypeScript?', mockConfig);

		assert.strictEqual(response.providerName, 'Brave Answers');
		assert.ok(response.answers && response.answers.length > 0, 'Should return at least one answer');

		const firstAnswer = response.answers![0];
		assert.ok(firstAnswer.answer, 'Answer should have content');
		assert.strictEqual(firstAnswer.question, 'What is TypeScript?');
	});
});
