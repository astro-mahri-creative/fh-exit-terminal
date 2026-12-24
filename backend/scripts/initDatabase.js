const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const {
  Universe,
  UniverseStatusThreshold,
  Code,
  CodeEffect,
  UserId,
  Phase,
  MetaGameRule,
  PhaxAlertMessage,
  CureStatus,
  Session,
  SessionCode,
  AnalyticsLog
} = require('../models');

// ─── Safety guard ─────────────────────────────────────────────────────
// This script wipes foundational collections (Universe, Code, UserId, …)
// and is destructive. backend/.env points at the production Atlas cluster
// in this repo, so an accidental `npm run init-db` will nuke prod codes
// and orphan every SessionCode that references them. Require an explicit
// opt-in flag so the destructive run can never happen by reflex.
//
// To run intentionally:
//   INIT_DB_FORCE=1 npm run init-db     (any shell)
//   npm run init-db -- --force          (works through npm script forwarder)
// ──────────────────────────────────────────────────────────────────────
const forceFromArg = process.argv.slice(2).includes('--force');
const forceFromEnv = process.env.INIT_DB_FORCE === '1' || process.env.INIT_DB_FORCE === 'true';
if (!forceFromArg && !forceFromEnv) {
  // Show what we'd be aiming at so a careful operator can sanity-check.
  let host = 'unknown';
  try {
    const m = (process.env.MONGODB_URI || '').match(/@([^/?]+)/);
    if (m) host = m[1];
  } catch (_) { /* noop */ }
  console.error('\n╳ initDatabase.js refused to run without an explicit force flag.');
  console.error('  Target MongoDB host: ' + host);
  console.error('  This will delete: Universe, UniverseStatusThreshold, Code, CodeEffect, UserId,');
  console.error('                    Phase, MetaGameRule, PhaxAlertMessage, CureStatus, Session, SessionCode.');
  console.error('  AnalyticsLog is preserved (it is the source of truth for the admin analytics tab).');
  console.error('  Re-run with:  INIT_DB_FORCE=1 npm run init-db   OR   npm run init-db -- --force\n');
  process.exit(1);
}

async function initDatabase() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('Connected to MongoDB');

    // Clear existing data. AnalyticsLog is intentionally NOT wiped — the
    // admin analytics endpoint sources from it and we want the historical
    // signal to survive reseeds. Session + SessionCode ARE wiped so that
    // regenerating Codes (new ObjectIds) doesn't leave a trail of orphan
    // session_code rows pointing at deleted code documents.
    console.log('Clearing existing data...');
    await Universe.deleteMany({});
    await UniverseStatusThreshold.deleteMany({});
    await Code.deleteMany({});
    await CodeEffect.deleteMany({});
    await UserId.deleteMany({});
    await Phase.deleteMany({});
    await MetaGameRule.deleteMany({});
    await PhaxAlertMessage.deleteMany({});
    await CureStatus.deleteMany({});
    await Session.deleteMany({});
    await SessionCode.deleteMany({});

    // Initialize Universe Status Thresholds
    console.log('Creating universe status thresholds...');
    await UniverseStatusThreshold.create([
      {
        statusName: 'TRANSCENDED',
        minCases: null,
        maxCases: null,
        canSpread: false,
        description: 'Dimensional transcendence - completely locked, no effects',
        colorPrimary: '#9575cd',
        colorSecondary: '#5e35b1'
      },
      {
        statusName: 'PRESERVED',
        minCases: null,
        maxCases: null,
        canSpread: false,
        description: 'PHAX stronghold - cases locked low, no increases allowed',
        colorPrimary: '#4a90d9',
        colorSecondary: '#2a5a8a'
      },
      {
        statusName: 'COMPROMISED',
        minCases: null,
        maxCases: null,
        canSpread: true,
        description: 'Contested territory - all effects active',
        colorPrimary: '#FFA500',
        colorSecondary: '#00FF00'
      },
      {
        statusName: 'LIBERATED',
        minCases: null,
        maxCases: null,
        canSpread: false,
        description: 'FHEELS victory - fully locked from all effects',
        colorPrimary: '#8B4513',
        colorSecondary: '#FFD700'
      },
      {
        statusName: 'QUARANTINED',
        minCases: null,
        maxCases: null,
        canSpread: false,
        description: 'Total quarantine - completely locked, no effects',
        colorPrimary: '#c94040',
        colorSecondary: '#7b1a1a'
      }
    ]);

    // Initialize Universes
    console.log('Creating universes...');
    const universeData = [
      { name: 'D3N.74L', initCases: 437291, startPct: 0.28 },
      { name: 'M1D.H00', initCases: 1823054, startPct: 0.50 },
      { name: 'PL4.N75', initCases: 19182, startPct: 0.40 },
      { name: '789.YKK', initCases: 891437, startPct: 0.38 },
      { name: 'L0K.R99', initCases: 2544763, startPct: 0.60 },
      { name: '50H.YP3', initCases: 72459, startPct: 0.55 },
      { name: 'DP4.35T', initCases: 614388, startPct: 0.72 },
      { name: 'GA1.A14', initCases: 1247901, startPct: 0.35 },
      { name: 'BX9.R55', initCases: 308547, startPct: 0.62 }
    ];

    const createdUniverses = [];
    for (let i = 0; i < universeData.length; i++) {
      const u = universeData[i];
      const currentCases = Math.floor(u.initCases * u.startPct);
      let status = 'COMPROMISED';
      let canSpread = true;

      if (currentCases >= u.initCases) {
        status = 'QUARANTINED';
        canSpread = false;
      } else if (currentCases <= 0) {
        status = 'TRANSCENDED';
        canSpread = false;
      } else if (currentCases >= u.initCases * 0.70) {
        status = 'LIBERATED';
        canSpread = false;
      } else if (currentCases <= u.initCases * 0.30) {
        status = 'PRESERVED';
        canSpread = false;
      }

      const universe = await Universe.create({
        name: u.name,
        displayOrder: i + 1,
        initializationCases: u.initCases,
        initialCurrentCases: currentCases,
        currentCases,
        status,
        canSpread
      });
      createdUniverses.push(universe);
    }

    // Initialize Codes
    // Source: Project L Puzzle Component Catalog — Terminal Codes sheet
    // Only codes with a populated STATUS value are included.
    // Effect dimension assignments marked TBD pending universe mapping finalization.
    console.log('Creating codes...');
    const codesData = [
      // Tier 1: PHAX — Phase 1 PRODUCTION
      {
        code: 'CERT',
        tier: 1,
        name: 'Certification Protocol',
        alignment: 'PHAX',
        status: 'Phase 1 PRODUCTION',
        sourceRoom: 'PHXHUB',
        discoveryMethod: 'Screen',
        effectType: 'Eradicate'
      },

      // Tier 2: PHAX — Phase 1 COMPLETE
      {
        code: 'TPGM',
        tier: 2,
        name: 'Top Game Cipher',
        alignment: 'PHAX',
        status: 'Phase 1 COMPLETE',
        sourceRoom: 'ARCADE',
        discoveryMethod: 'Screen',
        effectType: 'Eradicate'
      },

      // Tier 2: FHEELS — Phase 1 FABRICATION
      {
        code: 'MGCB',
        tier: 2,
        name: 'Margin Book Cipher',
        alignment: 'FHEELS',
        status: 'Phase 1 FABRICATION',
        sourceRoom: 'PERCEP',
        discoveryMethod: 'Physical',
        effectType: 'Spread'
      },

      // Tier 3: FHEELS — Phase 1
      {
        code: 'CMPR',
        tier: 3,
        name: 'Compare Protocol',
        alignment: 'FHEELS',
        status: 'Phase 1',
        sourceRoom: 'BATTIC',
        discoveryMethod: 'Physical',
        effectType: 'Spread'
      },

      // Tier 4: FHEELS — Phase 1 TESTING
      {
        code: 'OPLT',
        tier: 4,
        name: 'Compliance Audit',
        alignment: 'FHEELS',
        status: 'Phase 1 TESTING',
        sourceRoom: 'SPLTFU',
        discoveryMethod: 'Physical',
        effectType: 'Spread'
      },

      // Tier 2: FHEELS
      {
        code: 'SGMA',
        tier: 2,
        name: 'Sigma Infiltration',
        alignment: 'FHEELS',
        status: 'Phase 1',
        discoveryMethod: 'Physical',
        effectType: 'Spread'
      },

      // Tier 4: SIGSEV — Phase 1
      {
        code: 'RMPI',
        tier: 4,
        name: 'Recruitment Package',
        alignment: 'SIGSEV',
        status: 'Phase 1',
        sourceRoom: 'BITEHL',
        discoveryMethod: 'Physical',
        effectType: 'Amplify'
      },

      // Tier 2: SIGSEV — Phase 1
      {
        code: 'PRWC',
        tier: 2,
        name: 'Hallway B Amplifier',
        alignment: 'SIGSEV',
        status: 'Phase 1',
        sourceRoom: 'SPLTFU',
        discoveryMethod: 'Sensory',
        effectType: 'Amplify'
      },

      // Tier 5: SIGSEV — Break Preserved
      {
        code: 'RVLT',
        tier: 5,
        name: 'Revolution Protocol',
        alignment: 'SIGSEV',
        status: 'Phase 1',
        discoveryMethod: 'Physical',
        effectType: 'Break Preserved'
      },

      // Tier 5: PHAX — Break Liberated
      {
        code: 'CURE',
        tier: 5,
        name: 'Containment Override',
        alignment: 'PHAX',
        status: 'Phase 1',
        discoveryMethod: 'Physical',
        effectType: 'Break Liberated'
      },

      // ─── Added post-launch (not part of the original catalog import) ───
      // Tier 1: SIGSEV — Targeting (polarizing)
      {
        code: 'WVFM',
        tier: 1,
        name: 'Wavefront Modulation',
        alignment: 'SIGSEV',
        effectType: 'Target Nearest Goal'
      },

      // Tier 2: SIGSEV — Targeting (equalizing)
      {
        code: 'DSGF',
        tier: 2,
        name: 'Dead Signal Feedback',
        alignment: 'SIGSEV',
        effectType: 'Target Furthest Goal'
      },

      // Tier 2: FHEELS — Spread
      {
        code: 'BXRJ',
        tier: 2,
        name: 'Bypass Rejection Protocol',
        alignment: 'FHEELS',
        effectType: 'Spread'
      },

      // Tier 2: PHAX — Eradicate
      {
        code: 'NTMU',
        tier: 2,
        name: 'Nominal Threshold Mandate',
        alignment: 'PHAX',
        effectType: 'Eradicate'
      },

      // Tier 1: SIGSEV — Amplify (lower-tier multiplier)
      {
        code: 'LYUE',
        tier: 1,
        name: 'Low Yield Undertone Echo',
        alignment: 'SIGSEV',
        discoveryMethod: 'Sensory',
        effectType: 'Amplify'
      },

      // Tier 2: PHAX — Eradicate (revealed on the mouse's tongue in the mouse video)
      {
        code: 'TVOD',
        tier: 2,
        name: 'Tongue Visual Override Directive',
        alignment: 'PHAX',
        discoveryMethod: 'Screen',
        effectType: 'Eradicate'
      },

      // Tier 3: SIGSEV — Amplify
      {
        code: 'HCFY',
        tier: 3,
        name: 'Hyper Cranial Fractal Years',
        description: '[REDACTED]',
        alignment: 'SIGSEV',
        effectType: 'Amplify'
      },

      // Tier 4: FHEELS — Spread + Amplify
      {
        code: 'FAES',
        tier: 4,
        name: 'Fabrication Escalation Sequence',
        description: 'Injects fabricated cases into a dimension and amplifies all activity this cycle.',
        alignment: 'FHEELS',
        effectType: 'Spread + Amplify'
      }
    ];

    const createdCodes = [];
    for (const codeData of codesData) {
      const code = await Code.create(codeData);
      createdCodes.push(code);
    }

    // Initialize Code Effects
    // Effect dimension (universe) assignments are TBD in the source catalog.
    // Values started from the Terminal Codes sheet; CERT, TPGM and SGMA were
    // later retuned in production, and the seed follows production.
    // Update universe references once dimension mapping is finalized.
    console.log('Creating code effects...');
    const codeEffectsData = [
      // CERT effects (Tier 1 — Eradicate)
      { code: 'CERT', effect: -1078, effectType: 'standard' },

      // TPGM effects (Tier 2 — Eradicate, two separate effects)
      { code: 'TPGM', effect: -1481, effectType: 'standard' },
      { code: 'TPGM', effect: -700, effectType: 'standard' },

      // MGCB effects (Tier 2 — Spread)
      { code: 'MGCB', effect: 600, effectType: 'standard' },

      // CMPR effects (Tier 3 — Spread)
      { code: 'CMPR', effect: 1400, effectType: 'standard' },

      // OPLT effects (Tier 4 — Spread)
      { code: 'OPLT', effect: 2500, effectType: 'standard' },

      // SGMA effects (Tier 2 — Spread)
      { code: 'SGMA', effect: 777, effectType: 'standard' },

      // RMPI effects (Tier 4 — Amplify 2.4x, applies to all universes)
      { code: 'RMPI', effect: 2.4, effectType: 'amplify', targetMode: 'all' },

      // PRWC effects (Tier 2 — Amplify 1.3x, applies to all universes)
      { code: 'PRWC', effect: 1.3, effectType: 'amplify', targetMode: 'all' },

      // RVLT effects (Tier 5 — Break Preserved)
      { code: 'RVLT', effect: 0, effectType: 'break_preserved' },

      // CURE effects (Tier 5 — Break Liberated)
      { code: 'CURE', effect: 0, effectType: 'break_liberated' },

      // WVFM effects (Tier 1 — nearest_goal, polarizing). Symmetric pair:
      // the sign routes an effect to a bucket, so one negative and one
      // positive row of equal magnitude let a faction-neutral SIGSEV code act
      // on whichever option the player picks without favoring either.
      // Flavor: SIGSEV sharpening the outcome the player chose.
      { code: 'WVFM', effect: -250, effectType: 'standard', targetMode: 'nearest_goal' },
      { code: 'WVFM', effect: 250, effectType: 'standard', targetMode: 'nearest_goal' },

      // DSGF effects (Tier 2 — furthest_goal, equalizing). Same symmetric
      // shape. Flavor: SIGSEV smearing the board and prolonging the conflict.
      // Paired against WVFM so the two forces counteract each other at the
      // board level rather than one dictating the long-run attractor.
      { code: 'DSGF', effect: -500, effectType: 'standard', targetMode: 'furthest_goal' },
      { code: 'DSGF', effect: 500, effectType: 'standard', targetMode: 'furthest_goal' },

      // BXRJ effects (Tier 2 — Spread)
      { code: 'BXRJ', effect: 700, effectType: 'standard' },

      // NTMU effects (Tier 2 — Eradicate)
      { code: 'NTMU', effect: -900, effectType: 'standard' },

      // LYUE effects (Tier 1 — Amplify 1.15x, applies to all universes).
      // Below PRWC's 1.3x, the lowest amplifier until now.
      { code: 'LYUE', effect: 1.15, effectType: 'amplify', targetMode: 'all' },

      // TVOD effects (Tier 2 — Eradicate)
      { code: 'TVOD', effect: -900, effectType: 'standard' },

      // HCFY effects (Tier 3 — Amplify 2.5x, applies to all universes)
      { code: 'HCFY', effect: 2.5, effectType: 'amplify', targetMode: 'all' },

      // FAES effects (Tier 4 — Spread, plus Amplify 1.2x on all universes)
      { code: 'FAES', effect: 2000, effectType: 'standard' },
      { code: 'FAES', effect: 1.2, effectType: 'amplify', targetMode: 'all' }
    ];

    for (const effectData of codeEffectsData) {
      const code = createdCodes.find(c => c.code === effectData.code);
      if (code) {
        await CodeEffect.create({
          codeId: code._id,
          universeId: null,
          targetMode: effectData.targetMode || 'random',
          effectValue: effectData.effect,
          effectType: effectData.effectType
        });
      }
    }

    // Initialize Meta-Game Rules
    console.log('Creating meta-game rules...');
    await MetaGameRule.create([
      {
        ruleName: 'Compromised Amplification',
        conditionType: 'universe_status',
        conditionDefinition: JSON.stringify({ any_universe_status: 'COMPROMISED' }),
        effectDefinition: JSON.stringify({ multiplier: 2.0, applies_to: 'code_tiers', tiers: [4, 5] }),
        isActive: true,
        priority: 10
      },
      {
        ruleName: 'Synergy Protocol',
        conditionType: 'code_combination',
        conditionDefinition: JSON.stringify({ required_codes: ['CERT', 'TPGM', 'MGCB'] }),
        effectDefinition: JSON.stringify({ bonus_effect: { universe: 'all', value: -500 } }),
        isActive: true,
        priority: 5
      },
      {
        ruleName: 'Phase 2 Cure Unlock',
        conditionType: 'phase_specific',
        conditionDefinition: JSON.stringify({ phase_number: 2, total_cases_below: 100000 }),
        effectDefinition: JSON.stringify({ trigger_cure: true }),
        isActive: true,
        priority: 20
      }
    ]);

    // Initialize PHAX Alert Messages
    console.log('Creating PHAX alert messages...');
    const messagesData = [
      // Optimized states
      { text: 'CONTAINMENT PROTOCOLS OPTIMAL. DIMENSIONAL STABILITY AT 98.7%. EXCELLENT WORK, TERMINAL OPERATOR.', trigger: 'optimized_states' },
      { text: 'IFLU SUPPRESSION SUCCESSFUL ACROSS MULTIPLE SECTORS. PHAX ADVANCEMENT PROTOCOLS ENGAGED.', trigger: 'optimized_states' },
      { text: 'SYSTEM EFFICIENCY MAXIMIZED. TECH-INTEGRATION HUBS EXPANDING. CONTINUE CURRENT TRAJECTORY.', trigger: 'optimized_states' },
      
      // Active/stable states
      { text: 'DIMENSIONAL NETWORK STATUS: STABLE. IFLU CONTAINMENT WITHIN ACCEPTABLE PARAMETERS.', trigger: 'active_stable_states' },
      { text: 'MONITORING CONTINUES. ALL SECTORS REPORTING STANDARD OPERATIONAL METRICS.', trigger: 'active_stable_states' },
      { text: 'PHAX PROTOCOLS MAINTAINING EQUILIBRIUM. VIGILANCE REQUIRED.', trigger: 'active_stable_states' },
      
      // Compromised is the normal baseline — use neutral monitoring messages
      { text: 'MONITORING CONTINUES. DIMENSIONAL NETWORK WITHIN EXPECTED PARAMETERS.', trigger: 'compromised_states' },
      { text: 'STANDARD OPERATIONS. IFLU CASE LEVELS HOLDING ACROSS ALL SECTORS.', trigger: 'compromised_states' },
      { text: 'ALL SECTORS ONLINE. AWAITING TERMINAL OPERATOR INPUT.', trigger: 'compromised_states' },
      
      // Liberated states
      { text: 'CRITICAL FAILURE: SECTOR CONNECTION LOST. DIMENSIONAL NETWORK BREACHED.', trigger: 'liberated_states' },
      { text: 'EMERGENCY PROTOCOLS ACTIVATED. UNAUTHORIZED LIBERATION SEQUENCE DETECTED.', trigger: 'liberated_states' },
      { text: 'CATASTROPHIC CONTAINMENT FAILURE. PHAX AUTHORITY UNDERMINED.', trigger: 'liberated_states' },
      
      // Locked states (QUARANTINED or TRANSCENDED)
      { text: 'DIMENSIONAL LOCK DETECTED. ONE OR MORE SECTORS BEYOND OPERATIONAL REACH.', trigger: 'locked_states' },
      { text: 'PERMANENT STATUS LOCK CONFIRMED. AFFECTED SECTORS NO LONGER RESPOND TO CODE INPUT.', trigger: 'locked_states' },
      { text: 'IRREVERSIBLE STATE ACHIEVED. LOCKED DIMENSIONS REQUIRE ADMINISTRATIVE OVERRIDE.', trigger: 'locked_states' },
      
      // Cure discovery
      { text: 'ALERT: ANOMALOUS HEALING PROTOCOL DETECTED. SOURCE UNKNOWN. ANALYZING...', trigger: 'cure_discovery' },
      { text: 'WARNING: UNAUTHORIZED CURE SEQUENCE ACTIVATED. PHAX REVIEW PENDING.', trigger: 'cure_discovery' },
      
      // Balanced/mixed states
      { text: 'DIMENSIONAL NETWORK STATUS: VARIABLE. MULTIPLE CONTAINMENT STATES ACTIVE.', trigger: 'balanced_states' },
      { text: 'SYSTEM ANALYSIS: CONFLICTING PROTOCOLS DETECTED. PERFORMANCE INCONSISTENT.', trigger: 'balanced_states' },
      
      // Extreme FHEELS victory
      { text: 'SYSTEM FAILURE IMMINENT. FHEELS INFILTRATION AT CRITICAL LEVELS.', trigger: 'extreme_fheels_victory' },
      { text: 'CATASTROPHIC NETWORK COLLAPSE. MULTIPLE DIMENSIONAL DISCONNECTIONS.', trigger: 'extreme_fheels_victory' }
    ];

    for (const msgData of messagesData) {
      await PhaxAlertMessage.create({
        messageText: msgData.text,
        triggerCondition: msgData.trigger,
        isActive: true
      });
    }

    // Initialize User IDs (13 admin + 20 visitor)
    console.log('Creating user IDs...');
    const adminIds = [
      'fhadmn',
      'werdna', 'moguli', 'lexkan', 'flux42', 'aarona', 'pharma',
      'frothy', 'radish', 'toofio', 'dragan', 'xangib', 'omahri'
    ];
    for (const adminId of adminIds) {
      await UserId.create({
        userId: adminId,
        isAdmin: true
      });
    }

    // Generate 20 random visitor IDs
    for (let i = 0; i < 20; i++) {
      const userId = Math.random().toString(36).substring(2, 8).toLowerCase();
      await UserId.create({
        userId,
        isAdmin: false
      });
    }

    // Initialize Phase
    console.log('Creating initial phase...');
    await Phase.create({
      phaseNumber: 1,
      phaseName: 'Phase 1',
      isActive: true,
      narrativeDescription: 'Initial containment operations'
    });

    // Initialize Cure Status
    console.log('Creating cure status...');
    await CureStatus.create({
      isDiscovered: false
    });

    // Mark the seed completion as a system_reset in AnalyticsLog. Each
    // system_reset event opens a new analytics phase, and the admin tab
    // defaults to the newest one — so logging here makes the tab reflect
    // "this incarnation of the dataset" instead of carrying over stats from
    // before the reseed. Earlier phases stay reachable from the phase
    // selector; AnalyticsLog is deliberately not wiped above.
    //
    // No phaseNumber is stamped: the Phase doc created above always restarts
    // at 1 on a reseed, whereas the analytics phase numbering counts reset
    // events across the whole log. Writing 1 here would contradict it.
    console.log('Recording analytics reset point...');
    await AnalyticsLog.create({
      eventType: 'system_reset',
      userId: null,
      eventData: JSON.stringify({ source: 'init-db-script' })
    });

    console.log('\n✅ Database initialization complete!');
    console.log('\nCreated:');
    console.log(`- ${createdUniverses.length} universes`);
    console.log(`- ${createdCodes.length} codes`);
    console.log(`- ${await CodeEffect.countDocuments()} code effects`);
    console.log(`- ${messagesData.length} PHAX alert messages`);
    console.log(`- ${adminIds.length} admin user IDs`);
    console.log(`- 20 visitor user IDs`);
    
    console.log('\nAdmin User IDs:');
    adminIds.forEach(id => console.log(`  - ${id}`));
    
    console.log('\nSample Visitor User IDs:');
    const sampleVisitors = await UserId.find({ isAdmin: false }).limit(5);
    sampleVisitors.forEach(u => console.log(`  - ${u.userId}`));

    process.exit(0);
  } catch (error) {
    console.error('Error initializing database:', error);
    process.exit(1);
  }
}

initDatabase();
