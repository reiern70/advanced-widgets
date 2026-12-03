# Wicket Islands, the npm packages

The browser side of [Wicket Islands](https://github.com/apache/wicket/pull/1834), which Apache Wicket
does not publish on npm yet: the runtime, the adapters of React and Svelte and the Vite plugin,
unchanged, as `npm pack` makes them of `wicket-experimental/wicket-islands/npm` of its port to Wicket
11, the branch `islands-11.x` of apache/wicket, at da54459291, which has them as of 01a007a63d of the
branch `islands`, with its own version.

They are the work of The Apache Software Foundation, under the Apache License, Version 2.0, as the
`LICENSE` and `NOTICE` of each say. The Islands demo builds its chats with them; they go once Wicket
publishes them. Pack them again whenever the Wicket the demo runs on moves on, after
`npm ci --ignore-scripts` and `npm run build`.
