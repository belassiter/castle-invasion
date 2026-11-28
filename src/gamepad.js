function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Applies a deadzone and response curve to an analog stick axis in [-1, 1].
 */
export function applyDeadzone(value, deadzone = 0.18, curve = 1.35) {
  const num = Number(value) || 0;
  const abs = Math.abs(num);
  if (abs <= deadzone) return 0;

  const normalized = clamp((abs - deadzone) / (1 - deadzone), 0, 1);
  const curved = Math.pow(normalized, curve);
  return Math.sign(num) * curved;
}

/**
 * Polls the browser Gamepad API using standard Xbox controller mappings.
 */
export function createGamepadInput() {
  let prevAttack = false;
  let prevInteract = false;
  let prevConfirm = false;
  let prevMute = false;

  function poll() {
    const pads = navigator.getGamepads?.();
    let pad = null;
    if (pads) {
      for (const candidate of pads) {
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }
    }

    if (!pad) {
      prevAttack = false;
      prevInteract = false;
      prevConfirm = false;
      prevMute = false;
      return {
        connected: false,
        id: '',
        forward: 0,
        strafe: 0,
        turn: 0,
        attackPressed: false,
        interactPressed: false,
        confirmPressed: false,
        mutePressed: false,
      };
    }

    const axes = pad.axes ?? [];
    const buttons = pad.buttons ?? [];

    let strafe = applyDeadzone(axes[0] ?? 0, 0.18, 1.2);
    let forward = applyDeadzone(-(axes[1] ?? 0), 0.18, 1.2);
    let turn = applyDeadzone(axes[2] ?? 0, 0.18, 1.5);

    // D-Pad fallback
    if (buttons[12]?.pressed) forward += 1;
    if (buttons[13]?.pressed) forward -= 1;
    if (buttons[14]?.pressed) turn -= 1;
    if (buttons[15]?.pressed) turn += 1;

    forward = clamp(forward, -1, 1);
    strafe = clamp(strafe, -1, 1);
    turn = clamp(turn, -1, 1);

    const rt = buttons[7];
    const lt = buttons[6];
    const attackDown = Boolean((rt && (rt.value > 0.35 || rt.pressed)) || buttons[2]?.pressed || buttons[5]?.pressed);
    const interactDown = Boolean(buttons[0]?.pressed || (lt && (lt.value > 0.35 || lt.pressed)) || buttons[4]?.pressed);
    const confirmDown = Boolean(buttons[0]?.pressed || buttons[9]?.pressed);
    const muteDown = Boolean(buttons[8]?.pressed);

    const attackPressed = attackDown && !prevAttack;
    const interactPressed = interactDown && !prevInteract;
    const confirmPressed = confirmDown && !prevConfirm;
    const mutePressed = muteDown && !prevMute;

    prevAttack = attackDown;
    prevInteract = interactDown;
    prevConfirm = confirmDown;
    prevMute = muteDown;

    return {
      connected: true,
      id: pad.id ?? '',
      forward,
      strafe,
      turn,
      attackPressed,
      interactPressed,
      confirmPressed,
      mutePressed,
    };
  }

  return { poll };
}

