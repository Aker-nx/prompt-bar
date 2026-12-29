# prompt-bar

One bar above the Claude Code prompt box, in the terminal and the Desktop app:

    ◑ ctx 42%  ◔ 5h 24%  ◕ 7d 71%  cache warm 47m  [ Master prompt ]

- **Rings**: how full the context window is, and how much of the 5-hour and 7-day usage limits is used. Green, amber from 70%, red from 90%. A dash means Claude Code has no reading yet: limits arrive with the first reply, and only on a Claude subscription.
- **Cache**: minutes until the prompt cache expires, or `cold`. The time is Claude Code's own.
- **Master prompt**: rewrites the draft in the prompt box with the session's model and puts it back for you to read. It never sends. In the terminal, click it, or press ctrl+x then tab, then m.

The bar itself makes no model calls. Each press of Master prompt makes one, which counts toward your usage.

## Install

From a shell:

    claude plugin install prompt-bar --marketplace Aker-nx/prompt-bar

Or at the prompt of a terminal session:

    /plugin install prompt-bar --marketplace Aker-nx/prompt-bar

Or in the Desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Aker-nx/prompt-bar`, then Add plugin.

Then start a new session.

## Remove

    claude plugin uninstall prompt-bar

## Test

    claude plugin test .
