# MCP Web Search

A Visual Studio Code extension that adds web search capabilities via Brave Search as an MCP (Model Context Protocol) provider.

## Features

- **Dual Search Capabilities**: Access both web search results and AI-generated answers via Brave Search.
- **Rich Preview**: View search results in a beautifully rendered HTML preview directly within VS Code.
- **Extensible Provider Architecture**: Built with an architecture that allows for adding more search providers in the future.
- **Easy Configuration**: Manage your Brave Search API key and preferred provider via standard VS Code settings.

## Requirements

- A Brave Search API key (get one at [https://brave.com/search/api/](https://brave.com/search/api/))

## Extension Settings

This extension contributes the following settings:

* `mcpWebSearch.braveSearchApiKey`: Your Brave Search API key for web results.
* `mcpWebSearch.braveAnswersApiKey`: Your Brave Answers API key for AI-generated answers.
* `mcpWebSearch.activeProvider`: The search provider to use (e.g., `brave-search` or `brave-answers`). This setting is designed to allow for future expansion to other providers.

## Known Issues

- Currently only supports Brave Search (SearXNG support planned for future)

## Release Notes

### 0.0.1

Initial release with Brave Search support.