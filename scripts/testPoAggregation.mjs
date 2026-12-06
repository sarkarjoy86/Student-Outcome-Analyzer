// Self-test for CO% -> PO% aggregation (no DB / no server needed).
// Run:  node scripts/testPoAggregation.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { aggregatePO, computePOFromCOs, getMappingWeight } from '../src/utils/poAggregation.js'
import * as serverAgg from '../server/utils/poAggregation.js'
import { calculateAllAttainments, calculateStudentPO } from '../src/utils/comprehensiveCalculations.js'

let pass = 0, fail = 0
const near = (a, b) => Math.abs(a - b) < 1e-9
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : extra}`) }

// 1. Weight parsing
check('weight: 1/"1"/true -> 1', getMappingWeight(1) === 1 && getMappingWeight('1') === 1 && getMappingWeight(true) === 1)
check('weight: 0/""/null/undefined -> 0', [0, '', null, undefined, false, 'x', -1].every(v => getMappingWeight(v) === 0))
check('weight: 2/3 kept', getMappingWeight(2) === 2 && getMappingWeight('3') === 3)

// 2. PDF examples
const map = { CO1: { PO2: 1 }, CO2: { PO2: 1 } }
check('PDF ex.: CO1=72, CO2=38 binary matrix -> 55', near(computePOFromCOs('PO2', map, { CO1: 72, CO2: 38 }), 55))
check('PDF ex.: weights 1 and 3 -> 46.5', near(computePOFromCOs('PO2', { CO1: { PO2: 1 }, CO2: { PO2: 3 } }, { CO1: 72, CO2: 38 }), 46.5))
check('Excel ex.: (67.5 + 57.27)/2 = 62.385', near(computePOFromCOs('PO1', { CO1: { PO1: 1 }, CO4: { PO1: 1 } }, { CO1: 67.5, CO4: 57.27 }), 62.385))
check('rollback: method=max -> 72', near(computePOFromCOs('PO2', map, { CO1: 72, CO2: 38 }, null, 'max'), 72))

// 3. Edge cases
check('single CO -> PO equals CO', near(computePOFromCOs('PO1', { CO1: { PO1: 1 } }, { CO1: 63.3 }), 63.3))
check('unmapped PO -> 0', computePOFromCOs('PO5', map, { CO1: 90, CO2: 90 }) === 0)
check('empty mapping / null -> 0', computePOFromCOs('PO1', null, {}) === 0 && computePOFromCOs('PO1', {}, null) === 0)
check('unmeasured mapped CO is ignored', near(computePOFromCOs('PO2', map, { CO1: 80, CO2: 0 }, ['CO1']), 80))
check('no measured mapped CO -> 0', computePOFromCOs('PO2', map, { CO1: 80, CO2: 70 }, []) === 0)
check('student scoring 0 in a MEASURED CO still counts as 0', near(computePOFromCOs('PO2', map, { CO1: 80, CO2: 0 }, ['CO1', 'CO2']), 40))
check('missing CO value treated as 0', near(computePOFromCOs('PO2', map, { CO1: 60 }, ['CO1', 'CO2']), 30))
check('aggregatePO([]) -> null', aggregatePO([]) === null)
check('result stays within 0..100', (() => { const v = computePOFromCOs('PO2', map, { CO1: 100, CO2: 100 }); return v === 100 })())
check('PO <= max and >= min of its COs', (() => { const v = computePOFromCOs('PO2', map, { CO1: 91, CO2: 13 }); return v <= 91 && v >= 13 })())

// 4. Server copy identical in behaviour
check('server module == frontend module (same results)', (() => {
  const a = computePOFromCOs('PO2', { CO1: { PO2: 1 }, CO2: { PO2: 2 }, CO3: { PO2: 1 } }, { CO1: 10, CO2: 55, CO3: 99 }, ['CO1', 'CO2'])
  const b = serverAgg.computePOFromCOs('PO2', { CO1: { PO2: 1 }, CO2: { PO2: 2 }, CO3: { PO2: 1 } }, { CO1: 10, CO2: 55, CO3: 99 }, ['CO1', 'CO2'])
  return near(a, b)
})())
const here = path.dirname(fileURLToPath(import.meta.url))
const strip = s => s.replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//, '').trim()
check('server file body == frontend file body', strip(fs.readFileSync(path.join(here, '../src/utils/poAggregation.js'), 'utf8')) === strip(fs.readFileSync(path.join(here, '../server/utils/poAggregation.js'), 'utf8')))

// 5. Integration through the real engine (CO% untouched, PO% via new rule)
const students = [{ id: 'S1', name: 'A' }, { id: 'S2', name: 'B' }]
const assessments = [
  { _id: 'a1', type: 'midTerm', name: 'Mid', co: 'CO1', maxMarks: 20 },
  { _id: 'a2', type: 'final', name: 'Final', co: 'CO2', maxMarks: 50 },
]
const marks = {
  S1: { a1: { totalMark: 18 }, a2: { totalMark: 20 } }, // CO1 = 90, CO2 = 40
  S2: { a1: { totalMark: 8 }, a2: { totalMark: 45 } },  // CO1 = 40, CO2 = 90
}
const coMapping = {
  CO1: { PO1: 1, PO2: 1 },
  CO2: { PO1: 1 },
  CO3: { PO1: 1, PO3: 1 }, // CO3 never assessed
}
const r = calculateAllAttainments(students, marks, assessments, coMapping, 40, 50, 50, {})
check('engine: CO% unchanged (S1 CO1=90, CO2=40)', near(r.studentCOs.S1.CO1, 90) && near(r.studentCOs.S1.CO2, 40))
check('engine: PO1 S1 = avg(90,40)=65 (unassessed CO3 ignored)', near(r.studentPOs.S1.PO1, 65), String(r.studentPOs.S1.PO1))
check('engine: PO1 S2 = avg(40,90)=65', near(r.studentPOs.S2.PO1, 65), String(r.studentPOs.S2.PO1))
check('engine: PO2 (single CO1) = CO1', near(r.studentPOs.S1.PO2, 90) && near(r.studentPOs.S2.PO2, 40))
check('engine: PO3 (only unassessed CO3) = 0, not NaN', r.studentPOs.S1.PO3 === 0)
check('engine: PO4 (unmapped) = 0', r.studentPOs.S1.PO4 === 0)
check('engine: PO1 KPI% = 100 (both >= 50)', near(r.poAttainment.PO1.kpiPercentage, 100))
check('engine: PO2 KPI% = 50 (S1 90 yes, S2 40 no)', near(r.poAttainment.PO2.kpiPercentage, 50))
check('engine: PO3 attainment 0 when never measured', r.poAttainment.PO3.kpiPercentage === 0 || r.poAttainment.PO3.kpiPercentage === 100 * 0)
check('calculateStudentPO legacy signature (no measured set) works', near(calculateStudentPO('S1', 'PO1', assessments, coMapping, { CO1: 90, CO2: 40, CO3: 0 }), (90 + 40 + 0) / 3))

// 6. Consistency: every layer gives the same PO for the same CO values
const coPct = { CO1: 90, CO2: 40, CO3: 0 }
const measured = ['CO1', 'CO2']
const front = computePOFromCOs('PO1', coMapping, coPct, measured)
const serverSide = serverAgg.computePOFromCOs('PO1', coMapping, coPct, measured)
check('frontend / backend / lab / PO-recommendation use the same function -> identical PO', near(front, serverSide) && near(front, r.studentPOs.S1.PO1))

// 7. Longitudinal PO Recommendation credit-weighted logic (poRecommendationRoutes + PORecommendationMatrix)
const simLongitudinal = (courses) => {
  const poWS = {}, poCS = {}, poCC = {}
  for (let p = 1; p <= 12; p++) { poWS[`PO${p}`] = 0; poCS[`PO${p}`] = 0; poCC[`PO${p}`] = 0 }
  courses.forEach(c => {
    const cr = c.creditHours
    const measuredCOSet = new Set(c.coDetailsList.map(i => i.co))
    for (let p = 1; p <= 12; p++) {
      const poKey = `PO${p}`
      const hasMeasuredMapped = Object.keys(c.mapping).some(
        coK => getMappingWeight(c.mapping[coK]?.[poKey]) > 0 && measuredCOSet.has(coK)
      )
      if (hasMeasuredMapped) {
        const val = serverAgg.computePOFromCOs(poKey, c.mapping, c.courseCOs, measuredCOSet)
        poWS[poKey] += val * cr
        poCS[poKey] += cr
        poCC[poKey] += 1
      }
    }
  })
  return { poWS, poCS, poCC }
}

const longRes = simLongitudinal([
  {
    creditHours: 3,
    mapping: { CO1: { PO2: 1 }, CO2: { PO2: 1 }, CO5: { PO9: 1 } }, // CO5 unassessed!
    coDetailsList: [{ co: 'CO1', attainment: 72 }, { co: 'CO2', attainment: 38 }],
    courseCOs: { CO1: 72, CO2: 38, CO5: 0 },
  },
  {
    creditHours: 1.5, // Lab course
    mapping: { CO1: { PO2: 1 }, CO2: { PO2: 1 } },
    coDetailsList: [{ co: 'CO1', attainment: 80 }, { co: 'CO2', attainment: 60 }],
    courseCOs: { CO1: 80, CO2: 60 },
  },
])
// Course 1 PO2 = (72+38)/2 = 55 (3 cr); Course 2 PO2 = (80+60)/2 = 70 (1.5 cr)
// Credit-weighted PO2 = (55*3 + 70*1.5) / 4.5 = (165 + 105) / 4.5 = 60.0
check('longitudinal credit-weighted PO2 = 60.0', near(longRes.poWS.PO2 / longRes.poCS.PO2, 60))
check('longitudinal unassessed CO5->PO9 adds 0 ghost credits', longRes.poCS.PO9 === 0 && longRes.poCC.PO9 === 0)

// 8. Genuine 0% score on a MEASURED CO still counts in longitudinal credits
const zeroScoreRes = simLongitudinal([
  {
    creditHours: 3,
    mapping: { CO1: { PO1: 1 } },
    coDetailsList: [{ co: 'CO1', attainment: 0 }], // Student was absent / scored 0 on assessed CO1
    courseCOs: { CO1: 0 },
  },
  {
    creditHours: 3,
    mapping: { CO1: { PO1: 1 } },
    coDetailsList: [{ co: 'CO1', attainment: 80 }],
    courseCOs: { CO1: 80 },
  },
])
check('genuine 0% on assessed CO counts in longitudinal PO (avg of 0 and 80 = 40)', near(zeroScoreRes.poWS.PO1 / zeroScoreRes.poCS.PO1, 40) && zeroScoreRes.poCC.PO1 === 2)

// 9. CQI weakness detection comparison (PDF Section 4: CO1=72%, CO2=38%, KPI=50%)
// Suppose 4 students:
//   St1: CO1=72, CO2=38 -> weighted_mean=55 (>=50 pass), under weights(1,3)=46.5 (<50 fail!)
//   St2: CO1=60, CO2=30 -> weighted_mean=45 (<50 fail! max would say 60 = pass!)
//   St3: CO1=80, CO2=70 -> weighted_mean=75 (>=50 pass)
//   St4: CO1=52, CO2=28 -> weighted_mean=40 (<50 fail! max would say 52 = pass!)
const cqiStudents = [
  { id: 'St1', name: 'S1' }, { id: 'St2', name: 'S2' },
  { id: 'St3', name: 'S3' }, { id: 'St4', name: 'S4' },
]
const cqiAsmts = [
  { _id: 'a1', type: 'midTerm', name: 'Mid', co: 'CO1', maxMarks: 100 },
  { _id: 'a2', type: 'final', name: 'Final', co: 'CO2', maxMarks: 100 },
]
const cqiMarks = {
  St1: { a1: { totalMark: 72 }, a2: { totalMark: 38 } },
  St2: { a1: { totalMark: 60 }, a2: { totalMark: 30 } },
  St3: { a1: { totalMark: 80 }, a2: { totalMark: 70 } },
  St4: { a1: { totalMark: 52 }, a2: { totalMark: 28 } },
}
const cqiMap = { CO1: { PO2: 1 }, CO2: { PO2: 1 } }
const cqiOut = calculateAllAttainments(cqiStudents, cqiMarks, cqiAsmts, cqiMap, 40, 50, 50, {})
// Under old MAX: all 4 had max >= 52 -> 100% KPI (masked CO2 weakness completely!)
// Under new WEIGHTED MEAN: St1=55 (>=50), St2=45 (<50), St3=75 (>=50), St4=40 (<50) -> 50% KPI!
check('CQI cohort: weighted_mean gives 50% KPI (2/4) instead of inflated 100% under max', near(cqiOut.poAttainment.PO2.kpiPercentage, 50))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
