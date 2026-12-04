# Wicket Islands, the npm packages

The browser side of [Wicket Islands](https://github.com/apache/wicket/pull/1834), which Apache Wicket
does not publish on npm yet: the runtime, the adapters of React and Svelte and the Vite plugin,
unchanged, as `npm pack` makes them of `wicket-experimental/wicket-islands/npm` of its port to Wicket
11, the branch `islands-11.x` of apache/wicket, at 05cc5379dd, which has them as of 64037d619c of the
branch `islands`, with its own version.

They are the work of The Apache Software Foundation, under the Apache License, Version 2.0, as the
`LICENSE` and `NOTICE` of each say. The port of Islands to Wicket 10, the branch `islands-10.x`,
which demo-islands runs on in this line, has the same packages but for their version: its commit
"Fit Islands into Wicket 10" changes only Wicket's Ajax library they talk to. The islands of
demo-islands, built from `frontend/islands`, are made with them; they go once Wicket publishes
them. Pack them again whenever the branch `demo-islands/install-wicket.sh` installs moves on, after
`npm ci --ignore-scripts` and `npm run build`.
