import streamDeck, {
  action,
  SingletonAction,
  KeyDownEvent,
  WillAppearEvent,
  DialRotateEvent,
  DialAction,
} from "@elgato/streamdeck";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const LITRA = "/opt/homebrew/bin/litra";

const BRIGHTNESS_STEP = 10;
const TEMPERATURE_STEP = 200;

interface LitraDevice {
  brightness_percent?: number;
  brightness_percentage?: number;
  brightness_in_lumen?: number;
  brightness_in_percentage?: number;
  minimum_brightness_in_lumen?: number;
  maximum_brightness_in_lumen?: number;
  temperature_in_kelvin?: number;
}

type LitraStatus =
  | "missing-cli"
  | "no-device"
  | "command-failed"
  | "invalid-json";

interface LitraResult {
  ok: boolean;
  status?: LitraStatus;
}

interface LitraDeviceResult {
  device: LitraDevice | null;
  status?: LitraStatus;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getCommandFailureStatus(error: unknown): LitraStatus {
  const message = getErrorMessage(error);
  return message.includes("ENOENT") ? "missing-cli" : "command-failed";
}

function getStatusLabel(status?: LitraStatus): string {
  switch (status) {
    case "missing-cli":
      return "No CLI";
    case "no-device":
      return "No device";
    case "invalid-json":
      return "Bad data";
    case "command-failed":
      return "Error";
    default:
      return "Unknown";
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function getLitraDevice(): Promise<LitraDeviceResult> {
  try {
    const { stdout } = await execFileAsync(LITRA, ["devices", "--json"], {
      timeout: 3000,
    });
    const devices = JSON.parse(stdout) as LitraDevice[];
    const device = devices[0] ?? null;
    return device ? { device } : { device: null, status: "no-device" };
  } catch (error) {
    const status =
      error instanceof SyntaxError ? "invalid-json" : getCommandFailureStatus(error);
    streamDeck.logger.warn("Unable to read Litra device state", {
      status,
      error: getErrorMessage(error),
    });
    return { device: null, status };
  }
}

async function runLitra(...args: string[]): Promise<LitraResult> {
  try {
    await execFileAsync(LITRA, args, { timeout: 3000 });
    return { ok: true };
  } catch (error) {
    const status = getCommandFailureStatus(error);
    streamDeck.logger.warn("Unable to run Litra command", {
      args,
      status,
      error: getErrorMessage(error),
    });
    return { ok: false, status };
  }
}

function getBrightnessPercent(device: LitraDevice | null): number | null {
  const explicitPercent =
    device?.brightness_percentage ??
    device?.brightness_percent ??
    device?.brightness_in_percentage;

  if (explicitPercent != null) {
    return Math.max(0, Math.min(100, Math.round(explicitPercent)));
  }

  if (
    device?.brightness_in_lumen == null ||
    device.minimum_brightness_in_lumen == null ||
    device.maximum_brightness_in_lumen == null
  ) {
    return null;
  }

  if (
    device.maximum_brightness_in_lumen <= 0 ||
    device.brightness_in_lumen < device.minimum_brightness_in_lumen ||
    device.brightness_in_lumen > device.maximum_brightness_in_lumen
  ) {
    return null;
  }

  const range =
    device.maximum_brightness_in_lumen - device.minimum_brightness_in_lumen;
  if (range <= 0) {
    return null;
  }

  return Math.round(
    ((device.brightness_in_lumen - device.minimum_brightness_in_lumen) /
      range) *
      100,
  );
}

async function getLitraDeviceWithBrightness(): Promise<LitraDeviceResult> {
  const result = await getLitraDevice();
  if (getBrightnessPercent(result.device) != null) {
    return result;
  }

  await delay(250);
  return getLitraDevice();
}

@action({ UUID: "com.martinlabs.litra.brightness" })
class LitraBrightness extends SingletonAction {
  private pct = 0;

  private async updateFeedback(action: DialAction, title?: string): Promise<void> {
    const result = await getLitraDeviceWithBrightness();
    const pct = getBrightnessPercent(result.device);
    if (pct != null) {
      this.pct = pct;
    }
    await action.setFeedback({
      ...(title ? { title } : {}),
      value: pct == null ? getStatusLabel(result.status) : `${this.pct}%`,
    });
  }

  private async snapToBoundary(ticks: number): Promise<void> {
    const result = await getLitraDevice();
    const device = result.device;
    if (
      device?.minimum_brightness_in_lumen == null ||
      device.maximum_brightness_in_lumen == null
    ) {
      return;
    }

    const boundary =
      ticks > 0
        ? device.maximum_brightness_in_lumen
        : device.minimum_brightness_in_lumen;
    await runLitra("brightness", "--value", String(boundary));
  }

  async onWillAppear(ev: WillAppearEvent): Promise<void> {
    const dial = ev.action as DialAction;
    await dial.setFeedbackLayout("$A1");
    await this.updateFeedback(dial, "Brightness");
  }

  async onDialRotate(ev: DialRotateEvent): Promise<void> {
    let commandResult: LitraResult;
    if (ev.payload.ticks > 0) {
      commandResult = await runLitra(
        "brightness-up",
        "--percentage",
        String(BRIGHTNESS_STEP),
      );
    } else {
      commandResult = await runLitra(
        "brightness-down",
        "--percentage",
        String(BRIGHTNESS_STEP),
      );
    }
    if (!commandResult.ok) {
      if (commandResult.status === "command-failed") {
        await this.snapToBoundary(ev.payload.ticks);
      }
      await this.updateFeedback(ev.action as DialAction);
      return;
    }

    await this.updateFeedback(ev.action as DialAction);
  }
}

@action({ UUID: "com.martinlabs.litra.toggle" })
class LitraToggle extends SingletonAction {
  async onKeyDown(ev: KeyDownEvent): Promise<void> {
    const result = await runLitra("toggle");
    if (result.ok) {
      await ev.action.showOk();
    } else {
      await ev.action.showAlert();
    }
  }
}

@action({ UUID: "com.martinlabs.litra.temperature" })
class LitraTemperature extends SingletonAction {
  private kelvin = 0;

  private async updateFeedback(action: DialAction, title?: string): Promise<void> {
    const result = await getLitraDevice();
    if (result.device?.temperature_in_kelvin != null) {
      this.kelvin = result.device.temperature_in_kelvin;
    }
    await action.setFeedback({
      ...(title ? { title } : {}),
      value:
        result.device?.temperature_in_kelvin == null
          ? getStatusLabel(result.status)
          : `${this.kelvin}K`,
    });
  }

  async onWillAppear(ev: WillAppearEvent): Promise<void> {
    const dial = ev.action as DialAction;
    await dial.setFeedbackLayout("$A1");
    await this.updateFeedback(dial, "Temp");
  }

  async onDialRotate(ev: DialRotateEvent): Promise<void> {
    let commandResult: LitraResult;
    if (ev.payload.ticks > 0) {
      commandResult = await runLitra(
        "temperature-up",
        "--value",
        String(TEMPERATURE_STEP),
      );
    } else {
      commandResult = await runLitra(
        "temperature-down",
        "--value",
        String(TEMPERATURE_STEP),
      );
    }
    if (!commandResult.ok) {
      await this.updateFeedback(ev.action as DialAction);
      return;
    }

    await this.updateFeedback(ev.action as DialAction);
  }
}

streamDeck.actions.registerAction(new LitraBrightness());
streamDeck.actions.registerAction(new LitraToggle());
streamDeck.actions.registerAction(new LitraTemperature());
streamDeck.connect();
