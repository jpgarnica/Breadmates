import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyKey, publicKeyProblem, secretKeyProblem } from '../src/lib/keys.js'

// Fake JWT-shaped strings built here, never real keys.
const jwt = (role) => `aaa.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.bbb`

test('classifies new and old style keys', () => {
  assert.equal(classifyKey('sb_publishable_abc123'), 'publishable')
  assert.equal(classifyKey('sb_secret_abc123'), 'secret')
  assert.equal(classifyKey(jwt('anon')), 'anon-jwt')
  assert.equal(classifyKey(jwt('service_role')), 'service-role-jwt')
  assert.equal(classifyKey(''), 'missing')
  assert.equal(classifyKey('your-publishable-key'), 'placeholder')
  assert.equal(classifyKey('hello'), 'unknown')
})

test('the browser key accepts publishable and anon, rejects secrets', () => {
  assert.equal(publicKeyProblem('sb_publishable_abc'), '')
  assert.equal(publicKeyProblem(jwt('anon')), '')
  assert.match(publicKeyProblem('sb_secret_abc'), /SECRET/)
  assert.match(publicKeyProblem(jwt('service_role')), /SECRET/)
  assert.match(publicKeyProblem('your-anon-key'), /not filled in/)
})

test('the server key accepts secret and service_role, rejects publishable', () => {
  assert.equal(secretKeyProblem('sb_secret_abc'), '')
  assert.equal(secretKeyProblem(jwt('service_role')), '')
  assert.match(secretKeyProblem('sb_publishable_abc'), /publishable/)
  assert.match(secretKeyProblem(jwt('anon')), /publishable/)
  assert.match(secretKeyProblem(''), /not filled in/)
})
