import request from 'supertest';
import express from 'express';

// jose is ESM-only. Fake the verifier: a token of the form "user-xyz" is valid and its subject is itself.
jest.mock('jose', () => ({
  createRemoteJWKSet: jest.fn(),
  jwtVerify: jest.fn(async (token: string) => {
    if (!token.startsWith('user-')) throw new Error('invalid token');
    return { payload: { sub: token } };
  }),
}));

import { registerApiRoutes } from '../routes';

const app = express();
app.use(express.json());
registerApiRoutes(app);

const asUser = (id = 'user-a') => ({ Authorization: `Bearer ${id}` });

async function createCharacter(user = 'user-a') {
  const res = await request(app)
    .post('/api/characters')
    .set(asUser(user))
    .send({ name: 'Tester', class: 'warrior' })
    .expect(200);
  return res.body as { id: string; currentLocationId: string; inventory: unknown[]; gold: number };
}

describe('API routes (shared by Express and the Netlify function)', () => {
  it('creates characters in the real starting location with a starter kit', async () => {
    const c = await createCharacter();
    expect(c.currentLocationId).toBe('village');
    expect(c.inventory.length).toBeGreaterThan(0);
  });

  it('serves the routes that used to 404 on Netlify', async () => {
    const c = await createCharacter();
    await request(app).get('/api/quests').expect(200);
    await request(app).get('/api/items').expect(200);
    await request(app).get('/api/achievements').expect(200);
    await request(app).get(`/api/characters/${c.id}/combat`).set(asUser()).expect(200);
    await request(app).get('/api/locations/forest/enemies').expect(200);
  });

  it('defines the enemies that quests reference', async () => {
    await request(app).get('/api/enemies/wolf').expect(200);
    await request(app).get('/api/enemies/bandit').expect(200);
  });

  it('rejects arbitrary fields on PATCH', async () => {
    const c = await createCharacter();
    await request(app).patch(`/api/characters/${c.id}`).set(asUser()).send({ id: 'x', hacked: true }).expect(400);
    await request(app).patch(`/api/characters/${c.id}`).set(asUser()).send({ gold: 123 }).expect(200);
  });

  it('runs a fight through to a victory that pays quest rewards', async () => {
    const c = await createCharacter();
    await request(app).patch(`/api/characters/${c.id}`).set(asUser()).send({ strength: 200, currentLocationId: 'training_grounds' }).expect(200);
    await request(app).post(`/api/characters/${c.id}/quests`).set(asUser()).send({ questId: 'training_basics' }).expect(200);
    await request(app).post(`/api/characters/${c.id}/quests`).set(asUser()).send({ questId: 'training_basics' }).expect(409);
    await request(app).post(`/api/characters/${c.id}/combat/start`).set(asUser()).send({ enemyId: 'training_dummy' }).expect(200);
    const hit = await request(app).post(`/api/characters/${c.id}/combat/action`).set(asUser()).send({ action: 'attack' }).expect(200);
    expect(hit.body.victory).toBe(true);
    // 10 xp (dummy) + 50 xp (quest) must both be counted
    expect(hit.body.character.experience).toBe(60);
    const quests = await request(app).get(`/api/characters/${c.id}/quests`).set(asUser()).expect(200);
    expect(quests.body[0].completed).toBe(true);
  });

  it('only lists characters for signed-in players', async () => {
    await request(app).get('/api/characters').expect(401);
  });

  it('equip returns a 400 instead of crashing on bad input', async () => {
    const c = await createCharacter();
    await request(app).post(`/api/characters/${c.id}/equip`).set(asUser()).send({ itemId: 'nope', slot: 'weapon' }).expect(404);
    await request(app).post(`/api/characters/${c.id}/equip`).set(asUser()).send({ slot: 'weapon' }).expect(400);
  });

  it('lists every enemy so the world map can place them', async () => {
    const res = await request(app).get('/api/enemies').expect(200);
    const ids = res.body.map((e: { id: string }) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['training_dummy', 'goblin', 'wolf', 'skeleton', 'bandit']));
  });

  it('enforces level gates when travelling', async () => {
    const c = await createCharacter();
    await request(app).post(`/api/characters/${c.id}/move`).set(asUser()).send({ locationId: 'forest' }).expect(403);
    await request(app).post(`/api/characters/${c.id}/move`).set(asUser()).send({ locationId: 'nowhere' }).expect(404);
    await request(app).post(`/api/characters/${c.id}/move`).set(asUser()).send({ locationId: 'training_grounds' }).expect(200);
    await request(app).patch(`/api/characters/${c.id}`).set(asUser()).send({ experience: 500 }).expect(200);
    await request(app).post(`/api/characters/${c.id}/move`).set(asUser()).send({ locationId: 'forest' }).expect(200);
  });

  it('requires an account to create or list characters', async () => {
    await request(app).post('/api/characters').send({ name: 'Anon', class: 'mage' }).expect(401);
    await request(app).post('/api/characters').set({ Authorization: 'Bearer not-a-real-token' }).send({ name: 'Anon', class: 'mage' }).expect(401);
    await request(app).get('/api/characters').expect(401);
  });

  it('lists only the signed-in account\'s characters', async () => {
    const mine = await createCharacter('user-list-a');
    await createCharacter('user-list-b');
    const res = await request(app).get('/api/characters').set(asUser('user-list-a')).expect(200);
    expect(res.body.map((c: { id: string }) => c.id)).toEqual([mine.id]);
  });

  it('keeps one account out of another account\'s character', async () => {
    const c = await createCharacter('user-owner');
    await request(app).get(`/api/characters/${c.id}`).set(asUser('user-intruder')).expect(403);
    await request(app).patch(`/api/characters/${c.id}`).set(asUser('user-intruder')).send({ gold: 9999 }).expect(403);
    await request(app).delete(`/api/characters/${c.id}`).set(asUser('user-intruder')).expect(403);
    await request(app).get(`/api/characters/${c.id}`).expect(401); // not signed in at all
    await request(app).get(`/api/characters/${c.id}`).set(asUser('user-owner')).expect(200);
  });

  it('lets the owner delete a character', async () => {
    const c = await createCharacter('user-del');
    await request(app).delete(`/api/characters/${c.id}`).set(asUser('user-del')).expect(200);
    await request(app).get(`/api/characters/${c.id}`).set(asUser('user-del')).expect(404);
  });
});
