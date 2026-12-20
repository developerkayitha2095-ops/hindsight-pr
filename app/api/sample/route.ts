import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { handle } from '../../../lib/api.ts';
import { SAMPLE_NAMES } from '../../../lib/demo-data.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/sample?name=pr2 (default: sample). Only the names in SAMPLE_NAMES, so it cannot read other files. */
export const GET = async (req: Request) =>
  handle(async () => {
    const name = z.enum(SAMPLE_NAMES).parse(new URL(req.url).searchParams.get('name') ?? 'sample');
    return { diff: await readFile(join(process.cwd(), 'fixtures', `${name}.diff`), 'utf8') };
  });
