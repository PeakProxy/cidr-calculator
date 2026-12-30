import { isIP } from 'node:net'

function parseAddress(input) {
  let address = input.trim()
  if (address.startsWith('[') && address.endsWith(']') && address.includes(':')) {
    address = address.slice(1, -1)
  }
  const family = isIP(address)
  if (!family || address.includes('%')) throw new Error('Expected an IPv4 or IPv6 address without a zone or port.')
  if (family === 4) {
    const value = address.split('.').reduce((n, octet) => (n << 8n) | BigInt(octet), 0n)
    return { family, bits: 32, value }
  }

  // Convert a dotted IPv4 suffix into the last two IPv6 words.
  if (address.includes('.')) {
    const split = address.lastIndexOf(':') + 1
    const { value } = parseAddress(address.slice(split))
    address = address.slice(0, split) + (value >> 16n).toString(16) + ':' + (value & 65535n).toString(16)
  }
  const [before, after] = address.split('::')
  const left = before ? before.split(':') : []
  const right = after ? after.split(':') : []
  const words = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
  const value = BigInt('0x' + words.map((word) => word.padStart(4, '0')).join(''))
  return { family, bits: 128, value }
}

function formatAddress(value, family) {
  if (family === 4) return [24n, 16n, 8n, 0n].map((shift) => (value >> shift) & 255n).join('.')
  const words = value.toString(16).padStart(32, '0').match(/.{4}/g).map((word) => word.replace(/^0{1,3}/, ''))
  // Compress only the first longest run of at least two zero words.
  let start = 0
  let longest = 1
  let run = 0
  for (let i = 0; i < words.length; i++) {
    run = words[i] === '0' ? run + 1 : 0
    if (run > longest) {
      start = i - run + 1
      longest = run
    }
  }
  if (longest === 1) return words.join(':')
  return words.slice(0, start).join(':') + '::' + words.slice(start + longest).join(':')
}

function parseBlock(input) {
  const [address, length, extra] = input.trim().split('/')
  const { family, bits, value } = parseAddress(address)
  if (extra !== undefined || (length !== undefined && !/^(?:0|[1-9]\d{0,2})$/.test(length))) {
    throw new Error('Expected one decimal prefix length after the slash.')
  }
  const prefix = length === undefined ? bits : Number(length)
  if (prefix > bits) throw new Error(`IPv${family} prefix must be between 0 and ${bits}.`)
  const size = 1n << BigInt(bits - prefix)
  const network = value & ~(size - 1n)
  const cidr = formatAddress(network, family) + '/' + prefix
  return { family, prefix, cidr, size, network, last: network + size - 1n }
}

/** Return a JSON-safe summary. Decimal strings preserve exact 128-bit counts. */
export function subnet(input) {
  const { family, prefix, cidr, size, network, last } = parseBlock(input)
  const reserved = family === 4 && prefix <= 30 ? 1n : 0n
  const result = {
    cidr,
    family,
    network: formatAddress(network, family),
    lastAddress: formatAddress(last, family),
    firstUsable: formatAddress(network + reserved, family),
    lastUsable: formatAddress(last - reserved, family),
    totalAddresses: String(size),
    usableHosts: String(size - 2n * reserved),
  }
  if (family === 4) {
    result.broadcast = result.lastAddress
    result.subnetMask = formatAddress((1n << 32n) - size, 4)
    result.wildcardMask = formatAddress(size - 1n, 4)
  }
  return result
}

/** Cover an inclusive interval with the fewest aligned blocks. */
export function rangeToCidrs(start, end) {
  const first = parseAddress(start)
  const last = parseAddress(end)
  if (first.family !== last.family) throw new Error('Both addresses must belong to the same IP family.')
  if (first.value > last.value) throw new Error('Start address must be less than or equal to end address.')

  const blocks = []
  let current = first.value
  while (current <= last.value) {
    // The lowest set bit is the maximum block size aligned at this address.
    let size = current === 0n ? 1n << BigInt(first.bits) : current & -current
    const remaining = last.value - current + 1n
    while (size > remaining) size >>= 1n
    const prefix = first.bits - (size.toString(2).length - 1)
    blocks.push(formatAddress(current, first.family) + '/' + prefix)
    current += size
  }
  return blocks
}

/** Validate the entire allowlist and return its first matching block, if any. */
export function membership(address, cidrs) {
  const ip = parseAddress(address)
  if (!Array.isArray(cidrs) || !cidrs.length) throw new Error('Provide at least one CIDR to check.')
  const blocks = cidrs.map(parseBlock)
  const match = blocks.find((b) => b.family === ip.family && ip.value >= b.network && ip.value <= b.last)
  return {
    address: formatAddress(ip.value, ip.family),
    matched: match?.cidr ?? null,
    cidrs: blocks.map((block) => block.cidr),
  }
}
