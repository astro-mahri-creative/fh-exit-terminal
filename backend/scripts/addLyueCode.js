/*
 * Add the LYUE code to a live database without re-seeding it.
 *
 *   LYUE  tier 1  SIGSEV  ×1.15 amplify, all universes
 *
 * LYUE is a sensory-discovered SIGSEV code with a lower-tier multiplier: it
 * amplifies less than PRWC (×1.3), the lowest amplifier before it.
 *
 * initDatabase.js also seeds LYUE, but that script wipes the Code collection
 * and orphans every SessionCode, so it is no way to add one code to
 * production. This script only inserts LYUE and its one CodeEffect row.
 *
 * Balance: the amplifier stacking ceiling rises from about ×9.4 to about
 * ×10.8 (×1.15). The script prints the resulting ceiling.
 *
 * Usage (from backend/):
 *   node scripts/addLyueCode.js            # dry run, prints the plan
 *   node scripts/addLyueCode.js --apply    # write
 *
 * Idempotent: a second --apply finds LYUE in the desired state and does
 * nothing. If LYUE exists with different values, it is brought to the values
 * below.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { Code, CodeEffect } = require('../models');

const APPLY = process.argv.includes('--apply');

const CODE = { code: 'LYUE', tier: 1, alignment: 'SIGSEV', isCureCode: false, isActive: true };
const EFFECT = { effectValue: 1.15, effectType: 'amplify', targetMode: 'all', universeId: null, isPostCure: false };

function describe(e) {
  return `val=${e.effectValue} type=${e.effectType} mode=${e.targetMode}`;
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(APPLY ? 'WRITING to the database\n' : 'DRY RUN — pass --apply to write\n');

  let code = await Code.findOne({ code: CODE.code });
  if (!code) {
    console.log(`${CODE.code}: not found, will create (tier ${CODE.tier}, ${CODE.alignment})`);
    if (APPLY) code = await Code.create(CODE);
  } else {
    const drift = ['tier', 'alignment', 'isActive'].filter(k => code[k] !== CODE[k]);
    if (drift.length) {
      console.log(`${CODE.code}: exists, will update ${drift.join(', ')}`);
      if (APPLY) {
        Object.assign(code, CODE);
        await code.save();
      }
    } else {
      console.log(`${CODE.code}: exists with the desired code fields`);
    }
  }

  const existing = code ? await CodeEffect.find({ codeId: code._id }) : [];
  existing.forEach(e => console.log(`  effect before: ${describe(e)}`));
  const matches = existing.length === 1 &&
    existing[0].effectValue === EFFECT.effectValue &&
    existing[0].effectType === EFFECT.effectType &&
    existing[0].targetMode === EFFECT.targetMode;

  if (matches) {
    console.log('  effect already in the desired state, nothing to do');
  } else {
    console.log(`  effect after:  ${describe(EFFECT)}`);
    if (APPLY) {
      await CodeEffect.deleteMany({ codeId: code._id });
      await CodeEffect.create({ codeId: code._id, ...EFFECT });
      console.log('  written');
    }
  }

  // Report the amplifier stacking ceiling so the balance shift is visible.
  // On a dry run, project LYUE's row in place of whatever it holds now.
  const others = (await CodeEffect.find({ effectType: 'amplify' }))
    .filter(e => !code || String(e.codeId) !== String(code._id));
  const rows = [...others.map(e => e.effectValue), EFFECT.effectValue];
  const ceiling = rows.reduce((acc, v) => acc * v, 1);
  console.log(`\namplifier stacking ceiling ${APPLY ? 'is now' : 'would become'} ×${ceiling.toFixed(1)} ` +
    `(${rows.length} amplify rows)`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
