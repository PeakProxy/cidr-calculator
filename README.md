# CIDR & Subnet Calculator

[Use the calculator online at PeakProxy](https://peakproxy.io/tools/cidr-subnet-calculator)

Find a network’s boundaries, turn an inclusive IP range into the smallest set of CIDR blocks, or check an address against an allowlist. The CLI and JavaScript library run offline and use exact integer arithmetic for both IPv4 and IPv6.

## Run locally

Install [Node.js](https://nodejs.org/) 22.16 or newer. In Windows PowerShell, macOS Terminal or a Linux shell, run the following commands. You can also use GitHub’s **Code > Download ZIP**, extract the archive and open its folder in a terminal to skip the first two lines. No package installation or account is required.

```sh
git clone https://github.com/PeakProxy/cidr-calculator.git
cd cidr-calculator
node --version
npm test
npm start -- subnet 198.51.100.42/27
```

The example returns `198.51.100.32/27` with 32 addresses. The first usable address is `198.51.100.33` and the last is `198.51.100.62`.

## Commands

```sh
node cli.mjs subnet 2001:db8::9/64 --json
node cli.mjs range 192.0.2.5 192.0.2.14
node cli.mjs contains 192.0.2.7 192.0.2.0/29 2001:db8::/64
node cli.mjs --help
```

- `subnet CIDR` reports boundaries, totals and IPv4 masks. An address alone means a single host. Counts in JSON are decimal strings so large IPv6 values stay exact.
- `range START END` lists blocks from lowest to highest. Both endpoints are included. For the example above, the output is `192.0.2.5/32`, `192.0.2.6/31`, `192.0.2.8/30`, `192.0.2.12/31` and `192.0.2.14/32`.
- `contains IP CIDR ...` tests the entire address range of each entry, including boundary addresses. The example prints `Matched 192.0.2.0/29`. Add `--json` for the first normalized match or `null` and the normalized `cidrs` list.

Use `node cli.mjs` with `--json` for machine-readable output. A completed calculation exits with 0, including a membership miss. Bad input exits with 1 and writes a diagnostic to stderr.

## JavaScript

```js
import { subnet, rangeToCidrs, membership } from './index.mjs'

const blocks = rangeToCidrs('2001:db8::', '2001:db8::f')
console.log(blocks) // [ '2001:db8::/124' ]
console.log(subnet(blocks[0]).totalAddresses) // '16'
console.log(membership('2001:db8::10', blocks).matched) // null
```

## Troubleshooting and limits

- If Node cannot find `cli.mjs`, open the directory containing `package.json`. If PowerShell blocks the npm script, run `node --test` and `node cli.mjs` directly.
- Supply a plain IP without a port, IPv6 zone ID or leading zeros in IPv4 octets. Use a single decimal prefix from 0 to 32 or 128. A malformed entry fails the entire check.
- For a range, use two addresses of the same family in ascending order. An IPv4-mapped IPv6 address stays IPv6.
- IPv4 blocks through `/30` exclude the first and last addresses from usable counts. Both `/31` addresses, individual hosts and all IPv6 addresses count as usable. Local reservations, routing and service reachability can differ. The tool performs arithmetic only.

## Related PeakProxy tools

[Check your public IP](https://peakproxy.io/tools/whats-my-ip) · [Look up DNS and RDAP records](https://peakproxy.io/tools/dns-rdap-lookup) · [Browse all tools](https://peakproxy.io/tools)

[Documentation](https://docs.peakproxy.io/) · [PeakProxy](https://peakproxy.io/)
