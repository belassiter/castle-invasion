import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDeadzone, createGamepadInput } from '../src/gamepad.js';

function makeButton(pressed = false, value = pressed ? 1 : 0) {
  return { pressed, value };
}

function makePad({ axes = [0, 0, 0, 0], btns = {} } = {}) {
  const buttons = Array.from({ length: 16 }, (_, i) => btns[i] ?? makeButton(false));
  return {
    connected: true,
    id: 'Xbox Wireless Controller',
    axes,
    buttons,
  };
}

test('applyDeadzone zeroes small values and preserves signed full deflection', () => {
  assert.equal(applyDeadzone(0.1), 0);
  assert.equal(applyDeadzone(-0.17), 0);
  assert.equal(applyDeadzone(1), 1);
  assert.equal(applyDeadzone(-1), -1);
  const mid = applyDeadzone(0.6);
  assert.ok(mid > 0 && mid < 1);
});

test('createGamepadInput maps sticks, D-Pad, RT/RB/X attack, and A/LT/LB door interact', () => {
  let mockPads = [null];
  Object.defineProperty(globalThis, 'navigator', {
    value: { getGamepads: () => mockPads },
    configurable: true,
  });

  const gp = createGamepadInput();
  let state = gp.poll();
  assert.equal(state.connected, false);

  // Frame 1: sticks tilted, LT (6) + RT (7) pressed
  mockPads = [
    makePad({
      axes: [0.55, -0.7, 0.85, 0],
      btns: {
        6: makeButton(false, 0.8),
        7: makeButton(false, 0.75),
        8: makeButton(true),
        9: makeButton(true),
      },
    }),
  ];
  state = gp.poll();
  assert.equal(state.connected, true);
  assert.ok(state.strafe > 0);
  assert.ok(state.forward > 0);
  assert.ok(state.turn > 0);
  assert.equal(state.interactPressed, true);
  assert.equal(state.attackPressed, true);
  assert.equal(state.confirmPressed, true);
  assert.equal(state.mutePressed, true);

  // Frame 2: held triggers do not re-fire; D-Pad works
  mockPads = [
    makePad({
      btns: {
        6: makeButton(false, 0.8),
        7: makeButton(false, 0.75),
        12: makeButton(true),
        14: makeButton(true),
      },
    }),
  ];
  state = gp.poll();
  assert.equal(state.interactPressed, false);
  assert.equal(state.attackPressed, false);
  assert.equal(state.forward, 1);
  assert.equal(state.turn, -1);

  // Frame 3: release then test LB (4) and RB (5)
  mockPads = [makePad()];
  gp.poll();

  mockPads = [
    makePad({
      btns: {
        4: makeButton(true),
        5: makeButton(true),
      },
    }),
  ];
  state = gp.poll();
  assert.equal(state.interactPressed, true);
  assert.equal(state.attackPressed, true);
});

