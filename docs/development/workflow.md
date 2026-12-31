# Tickets and git

Work is planned in Tsumiki, project `TESS`. The project briefing there is authoritative if it differs from repository guidance. Report the difference in the ticket.

1. Read the whole ticket, its comments, its epic and the project briefing. Set it to `ANALYSIS` and comment your plan.
2. If a wrong guess would be expensive, ask in a comment, assign the ticket to a human and stop.
3. Set it to `IN_PROGRESS` and do exactly the ticket. Follow-up work becomes a new ticket.
4. Branch from an up-to-date `main`, named like `tess-42-short-slug`. Never commit to `main`.
5. Run the [required checks](testing.md), then commit with the ticket key (`TESS-42 Add layer opacity`), push and open a pull request against `main`. Say in it what the [new tests](testing.md#tests-in-a-pull-request) are needed for and what they cost.
6. Comment the PR link, what changed and the check results on the ticket. Set it to `REVIEW` and assign it to Alex. Never set a ticket to `DONE`.
