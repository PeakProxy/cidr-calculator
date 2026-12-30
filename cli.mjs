import { parseArgs } from 'node:util'
import { membership, rangeToCidrs, subnet } from './index.mjs'

const usage = `Usage:
  node cli.mjs subnet CIDR [--json]
  node cli.mjs range START END [--json]
  node cli.mjs contains IP CIDR [CIDR ...] [--json]

Example: node cli.mjs subnet 198.51.100.42/27`

function main() {
  const { positionals, values } = parseArgs({
    options: { help: { type: 'boolean', short: 'h' }, json: { type: 'boolean' } },
    allowPositionals: true,
  })
  if (values.help || !process.argv.slice(2).length) return console.log(usage)
  const [command, ...args] = positionals
  let result
  let output
  if (command === 'subnet' && args.length === 1) {
    result = subnet(args[0])
    const rows = [
      ['Canonical CIDR', result.cidr],
      ['Address family', 'IPv' + result.family],
      ['Network address', result.network],
      [result.family === 4 ? 'Broadcast address' : 'Last address', result.lastAddress],
      ['First usable', result.firstUsable],
      ['Last usable', result.lastUsable],
      ['Total addresses', result.totalAddresses],
      ['Usable hosts', result.usableHosts],
    ]
    if (result.family === 4) rows.push(['Subnet mask', result.subnetMask], ['Wildcard mask', result.wildcardMask])
    output = rows.map(([key, value]) => key + ': ' + value).join('\n')
  } else if (command === 'range' && args.length === 2) {
    result = rangeToCidrs(...args)
    output = result.join('\n')
  } else if (command === 'contains' && args.length >= 2) {
    result = membership(args[0], args.slice(1))
    output = result.matched ? 'Matched ' + result.matched : 'Not in allowlist'
  } else {
    throw new Error(usage)
  }
  console.log(values.json ? JSON.stringify(result, null, 2) : output)
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
