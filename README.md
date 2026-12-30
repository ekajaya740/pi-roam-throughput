# Throughput

Shows the model's throughput in tokens per second in a small meter at the top-left of the chat: live while a response
streams, and the newest answer's throughput when the session is idle. It stacks with other chat meters (such as
`pi-roam-cost-meter`) in a shared top-left row.

Pressing the chip opens a compact stats popup in the same modal pattern as `pi-roam-agent-role`: a recent throughput
graph, weighted average and peak TPS, output/generation/reasoning totals, live request details, and the last 10
responses with expandable token, cache, stop, and cost details. Escape, backdrop click, or the close button dismisses
it.

## Install

```sh
pi-roam plugin install git:github.com/ekajaya740/pi-roam-throughput@v0.2.0
```

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

The meter is a page hold (a web facet only): no kinds, agent tools or server facet.
