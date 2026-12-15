import { z } from "zod";

import { assertControlAllowed } from "@/lib/server/control/guard";
import { activeRun } from "@/lib/server/control/jobs";
import { ControlError } from "@/lib/server/control/errors";
import { readJsonBody } from "@/lib/server/control/request";
import { controlResponse } from "@/lib/server/control/response";
import {
  activeControlProfile,
  controlProfileOptions,
  pinnedControlProfile,
  saveControlProfile,
} from "@/lib/server/control/profile";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The request names an enum member; the server maps it to a fixed checkout and template. */
const bodySchema = z.object({ profile: z.enum(["legacy_rubric", "revised_dvwa", "revised_crapi"]) }).strict();

function state() {
  return { active: activeControlProfile(), pinned: pinnedControlProfile() !== null, options: controlProfileOptions() };
}

export async function GET() {
  return controlResponse(async () => state());
}

/**
 * Select the control profile (checkout + config template) used by Settings,
 * Doctor, and launches. Loopback-gated like every other control write; refused
 * while an experiment runs so a job never changes checkout underneath itself.
 */
export async function POST(req: Request) {
  return controlResponse(async () => {
    assertControlAllowed(req);
    const { profile } = await readJsonBody(req, bodySchema);
    if (pinnedControlProfile()) throw new ControlError("TESIS_CONTROL_PROFILE pins the control profile on this server.", 409);
    const running = await activeRun();
    if (running && profile !== activeControlProfile()) {
      throw new ControlError(`Experiment ${running.id} is still ${running.status}. Cancel it before switching profiles.`, 409);
    }
    await saveControlProfile(profile);
    return state();
  });
}
