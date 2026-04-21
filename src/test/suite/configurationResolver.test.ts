import * as assert from 'node:assert';
import { ConfigurationResolver } from '../../configurationResolver';

suite('ConfigurationResolver Test Suite', () => {
	test('resolve should return correct id for brave-search', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-search');
		assert.strictEqual(config.id, 'brave-search');
	});

	test('resolve should return correct id for brave-answers', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-answers');
		assert.strictEqual(config.id, 'brave-answers');
	});

	test('resolve should return valid default settings for brave-search', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-search');
		assert.ok(config.resultCount >= 1, 'resultCount should be at least 1');
		assert.ok(config.requestTimeout >= 1000, 'requestTimeout should be at least 1000ms');
	});

	test('resolve should return valid default settings for brave-answers', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-answers');
		assert.ok(config.resultCount >= 1, 'resultCount should be at least 1');
		assert.ok(config.requestTimeout >= 1000, 'requestTimeout should be at least 1000ms');
	});

	test('resolve should return apiKey as a string for all providers', () => {
		const resolver = new ConfigurationResolver();
		for (const id of ['brave-search', 'brave-answers']) {
			const config = resolver.resolve(id);
			assert.strictEqual(typeof config.apiKey, 'string', `apiKey should be a string for ${id}`);
		}
	});

	test('resolve should return empty apiKey for unknown provider', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('unknown-provider');
		assert.strictEqual(config.id, 'unknown-provider');
		assert.strictEqual(config.apiKey, '');
	});

	test('validateActiveProvider should throw for brave-search when API key is not set', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-search');
		if (!config.apiKey) {
			assert.throws(
				() => resolver.validateActiveProvider('brave-search'),
				/Missing API key/
			);
		}
	});

	test('validateActiveProvider should throw for brave-answers when API key is not set', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-answers');
		if (!config.apiKey) {
			assert.throws(
				() => resolver.validateActiveProvider('brave-answers'),
				/Missing API key/
			);
		}
	});

	test('validateActiveProvider should not throw when API key is present', () => {
		const resolver = new ConfigurationResolver();
		const config = resolver.resolve('brave-search');
		if (config.apiKey) {
			assert.doesNotThrow(() => resolver.validateActiveProvider('brave-search'));
		}
	});
});
