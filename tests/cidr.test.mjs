import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { membership, rangeToCidrs, subnet } from '../index.mjs'

test('IPv4 host bits are cleared before reporting subnet boundaries and masks', () => {
  assert.deepEqual(subnet('198.51.100.42/27'), {
    cidr: '198.51.100.32/27', family: 4, network: '198.51.100.32', lastAddress: '198.51.100.63',
    broadcast: '198.51.100.63', firstUsable: '198.51.100.33', lastUsable: '198.51.100.62',
    totalAddresses: '32', usableHosts: '30', subnetMask: '255.255.255.224', wildcardMask: '0.0.0.31',
  })
  assert.equal(subnet('0.0.0.0/0').usableHosts, '4294967294')
  assert.equal(subnet('192.0.2.1/31').usableHosts, '2')
  assert.equal(subnet('192.0.2.1').cidr, '192.0.2.1/32')
  assert.equal(subnet('192.0.2.1/32').usableHosts, '1')
})

test('IPv6 counts are exact, including the complete address space', () => {
  const block = subnet('2001:DB8::abc/64')
  assert.equal(block.cidr, '2001:db8::/64')
  assert.equal(block.usableHosts, '18446744073709551616')
  assert.equal(block.lastAddress, '2001:db8::ffff:ffff:ffff:ffff')
  assert.equal(block.broadcast, undefined)
  assert.equal(subnet('::/0').totalAddresses, String(2n ** 128n))
  assert.equal(subnet('[::ffff:192.0.2.1]').cidr, '::ffff:c000:201/128')
  assert.equal(subnet('1:0:0:2:0:0:3:0').cidr, '1::2:0:0:3:0/128')
})

test('inclusive range conversion handles unaligned, singleton and full ranges', () => {
  assert.deepEqual(rangeToCidrs('192.0.2.5', '192.0.2.14'), [
    '192.0.2.5/32', '192.0.2.6/31', '192.0.2.8/30', '192.0.2.12/31', '192.0.2.14/32',
  ])
  assert.deepEqual(rangeToCidrs('::1', '::1'), ['::1/128'])
  assert.deepEqual(rangeToCidrs('::', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'), ['::/0'])
  assert.deepEqual(rangeToCidrs('0.0.0.0', '255.255.255.255'), ['0.0.0.0/0'])
  assert.throws(() => rangeToCidrs('::2', '::1'), /Start address/)
  assert.throws(() => rangeToCidrs('::', '0.0.0.0'), /family/)
})

test('membership includes endpoints, keeps input order and separates families', () => {
  const list = ['::/0', '192.0.2.3/30', '192.0.2.3']
  assert.equal(membership('192.0.2.3', list).matched, '192.0.2.0/30')
  assert.equal(membership('192.0.2.0', list).matched, '192.0.2.0/30')
  assert.equal(membership('192.0.2.4', list).matched, null)
  assert.equal(membership('2001:db8::1', list).matched, '::/0')
  assert.throws(() => membership('::', [...list, 'invalid']))
})

test('malformed addresses and prefixes never broaden the requested block', () => {
  for (const invalid of ['::/', '::/1/3', '::/129', '::/-1', '::/1.5', '::/1e2', '::/00', '::%en0', '[::',
    '::1::1', '192.0.2.1/33', '192.0.2.256', '192.0.2.01', 'example.invalid']) {
    assert.throws(() => subnet(invalid), Error, invalid)
  }
})

test('CLI emits clean JSON and fails with a useful diagnostic on invalid input', () => {
  const cli = (...args) => spawnSync(process.execPath, ['cli.mjs', ...args], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
  })
  const hit = cli('contains', '2001:db8::1', '2001:db8::/64', '--json')
  assert.equal(hit.status, 0)
  assert.equal(JSON.parse(hit.stdout).matched, '2001:db8::/64')
  const bad = cli('subnet', '192.0.2.1/')
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /prefix/)
  assert.equal(bad.stdout, '')
})
