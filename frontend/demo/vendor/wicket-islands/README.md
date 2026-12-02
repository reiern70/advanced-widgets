# Wicket Islands, the npm packages

The browser side of [Wicket Islands](https://github.com/apache/wicket/pull/1834), which Apache Wicket
does not publish on npm yet: the runtime, the adapters of React and Svelte and the Vite plugin,
copied unchanged, without their tests, from `wicket-experimental/wicket-islands/npm/packages` of its
port to Wicket 11 ([apache/wicket#2057](https://github.com/apache/wicket/pull/2057)), which has them
as of e0c9e004cd of the branch `islands`.

They are the work of The Apache Software Foundation, under the Apache License, Version 2.0, as their
headers say. The Islands demo builds its chats with them; they go once Wicket publishes them. Copy
them again whenever the Wicket the demo runs on changes `Island.PROTOCOL`.
