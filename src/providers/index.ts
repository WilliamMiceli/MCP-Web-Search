import { SearchProvider } from './SearchProvider';
import { BraveSearchProvider } from './BraveSearchProvider';
import { BraveAnswersProvider } from './BraveAnswersProvider';

/**
 * Registry of all available search providers.
 * Add new providers here to make them available to the extension.
 */
export const PROVIDER_REGISTRY: SearchProvider[] = [
    new BraveSearchProvider(),
    new BraveAnswersProvider(),
    // Add future providers here:
    // new SearXNGProvider(),
    // new GoogleProvider(),
];

/**
 * Gets a provider by its ID.
 * 
 * @param id - The provider ID (e.g., 'brave').
 * @returns The matching SearchProvider or undefined if not found.
 */
export function getProviderById(id: string): SearchProvider | undefined {
    return PROVIDER_REGISTRY.find(p => p.id === id);
}

/**
 * Gets all available providers as a list of options for UI selection.
 * 
 * @returns Array of { id, name } objects.
 */
export function getAvailableProviders(): { id: string; name: string }[] {
    return PROVIDER_REGISTRY.map(p => ({ id: p.id, name: p.name }));
}