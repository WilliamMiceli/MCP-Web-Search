import * as assert from 'node:assert';
import { resolveProviderSettings } from '../../settings';

suite('Settings Test Suite', () => {
	test('resolveProviderSettings should return defaults for brave-search', () => {
		const settings = resolveProviderSettings('brave-search');
		assert.ok(settings.resultCount >= 1, 'resultCount should be at least 1');
		assert.ok(settings.requestTimeout >= 1000, 'requestTimeout should be at least 1000ms');
		assert.ok(settings.maxHistorySize >= 1, 'maxHistorySize should be at least 1');
	});

	test('resolveProviderSettings should return defaults for brave-answers', () => {
		const settings = resolveProviderSettings('brave-answers');
		assert.ok(settings.resultCount >= 1, 'resultCount should be at least 1');
		assert.ok(settings.requestTimeout >= 1000, 'requestTimeout should be at least 1000ms');
		assert.ok(settings.maxHistorySize >= 1, 'maxHistorySize should be at least 1');
	});

	test('resolveProviderSettings should return expected package.json defaults', () => {
		const settings = resolveProviderSettings('brave-search');
		assert.strictEqual(settings.resultCount, 10, 'Default resultCount should be 10');
		assert.strictEqual(settings.requestTimeout, 10000, 'Default requestTimeout should be 10000ms');
		assert.strictEqual(settings.maxHistorySize, 10, 'Default maxHistorySize should be 10');
	});

	test('resolveProviderSettings should return a complete settings object', () => {
		const settings = resolveProviderSettings('brave-search');
		assert.ok('resultCount' in settings, 'Settings should have resultCount');
		assert.ok('requestTimeout' in settings, 'Settings should have requestTimeout');
		assert.ok('maxHistorySize' in settings, 'Settings should have maxHistorySize');
		assert.strictEqual(typeof settings.resultCount, 'number');
		assert.strictEqual(typeof settings.requestTimeout, 'number');
		assert.strictEqual(typeof settings.maxHistorySize, 'number');
	});

	test('resolveProviderSettings should return valid defaults for unknown provider', () => {
		const settings = resolveProviderSettings('unknown-provider');
		assert.ok(settings.resultCount >= 1, 'resultCount should be at least 1');
		assert.ok(settings.requestTimeout >= 1000, 'requestTimeout should be at least 1000ms');
		assert.ok(settings.maxHistorySize >= 1, 'maxHistorySize should be at least 1');
	});
});
