/**
 * The version of the protocol between the runtime and the Wicket Islands Java module: the markup
 * of the host, the island state, the calls and their answers. The islands of separately built
 * bundles share the runtime of the bundle that loaded first, so it also covers the contract
 * between the runtime and the island modules, `IslandContext` and `IslandModule`: it
 * changes with every change to them, additions included. It is the same number as
 * `Island.PROTOCOL` on the server, and changes with it.
 */
export declare const PROTOCOL = 1;
