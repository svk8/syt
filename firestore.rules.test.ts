import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces Eight Pillars global gates across all blueprint collections', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    firestore: Record<string, unknown>;
  };

  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /email_verified == true/);
  assert.match(rules, /existing\(\)\.status != 'closed'/);
  assert.match(rules, /request\.time/);

  const collectionNames = Object.keys(blueprint.firestore).map((p) => {
    const parts = p.split('/').filter(Boolean);
    return parts[parts.length - 2];
  });

  for (const col of collectionNames) {
    if (col === 'users') {
      assert.ok(rules.includes('match /users/{userId}'), 'Missing rule block for users');
    } else {
      assert.ok(
        rules.includes(`match /${col}/`),
        `Missing rule block for blueprint collection: ${col}`
      );
    }
  }
});
