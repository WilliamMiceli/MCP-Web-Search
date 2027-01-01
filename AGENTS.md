# Project Description

- This is a VS Code extension written in TypeScript.



# Coding Rules

- Use TypeScript types directly instead of introducing `any` unless there is a clear local reason.
- Do not change generated output in `out/`; edit source files in `src/` instead.
- Avoid renaming public commands, configuration keys, provider ids, or exported APIs unless the task explicitly requires it.
- Prefer using VS Code APIs and the existing extension abstractions instead of introducing new infrastructure.
- Call out blockers, assumptions, and unverified behavior clearly.
- Do not fix unrelated issues while working on a targeted task.
- Prefer using the latest version of all software dependencies.



## Consistency

- Maintain consistent software architecture and styling across the project.
- Preserve the existing style of the file you are editing, including indentation, quote style, and import style.
- When changing configuration behavior, keep `package.json`, the resolver/settings code, and related tests consistent.
- When adding or changing providers, update the provider registry and the related provider tests.
- If tests are affected, update or add tests under `src/test/suite`.
- Keep documentation in sync when behavior, configuration, or user-facing commands change.



## Verification

- For code changes, run the narrowest relevant validation first.
- Before finishing substantial code changes, run `npm run compile` and `npm run lint`.

