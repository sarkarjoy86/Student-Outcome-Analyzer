import * as XLSX from 'xlsx-js-style'

/**
 * Export the complete Lab / Sessional Student Table to a beautifully styled Excel workbook.
 * 
 * Features:
 * - Multi-tier headers matching the Lab OBE structure:
 *   Tier 1: Parent Components (CPE, Lab Report, Lab Final, etc.)
 *   Tier 2: Session Names (Evaluation 1, Report 1, etc.)
 *   Tier 3: Rubric Sub-Criteria (or Total Mark)
 *   Tier 4: Mapped CO (CO1, CO2, etc.)
 *   Tier 5: Max Marks / Criteria Weight
 * - Direct total entry cell merging: if teacher entered unified total marks, the cells merge horizontally across sub-criteria!
 * - Clean Emerald theme matching the rest of the application
 * - Formatted Roll IDs as strings to preserve leading zeroes
 * - Color-coded Pass / Fail pills
 * - Summary / Class Average row at the bottom
 * - Automatic column width calculation
 */
export function exportLabStudentTableToExcel({
  courseInfo = {},
  students = [],
  tableStructure = [], // Array of components & sessions & sub-columns
  studentRows = [],    // Computed student mark records
  summaryStats = {},
  getGradeAndGP
}) {
  if (!students || students.length === 0) {
    alert('No student records available to export.')
    return
  }

  const wb = XLSX.utils.book_new()

  // Calculate total columns: 2 (Roll ID, Name) + data columns + 5 (Overall: Total, %, Grade, GP, Status)
  let totalDataCols = 0
  tableStructure.forEach(comp => {
    comp.sessions.forEach(sess => {
      totalDataCols += sess.cols.length
    })
  })

  const overallSpan = 5
  const totalColCount = 2 + totalDataCols + overallSpan

  // Hex Palettes for xlsx-js-style
  const C_DARK_EMERALD = '064E3B'
  const C_MID_EMERALD  = '047857'
  const C_LIGHT_GREEN  = '15803D'
  const C_MINT_HEADER  = 'D1FAE5'
  const C_LIGHT_ROW_ALT = 'F9FAFB'
  const C_WHITE        = 'FFFFFF'
  const C_GRAY_BORDER  = 'D1D5DB'
  const C_DARK_TEXT    = '111827'
  const C_PASS_BG      = 'DCFCE7'
  const C_PASS_FG      = '166534'
  const C_FAIL_BG      = 'FEE2E2'
  const C_FAIL_FG      = '991B1B'
  const C_SUMMARY_BG   = 'ECFDF5'

  const borderThin = {
    top: { style: 'thin', color: { rgb: C_GRAY_BORDER } },
    bottom: { style: 'thin', color: { rgb: C_GRAY_BORDER } },
    left: { style: 'thin', color: { rgb: C_GRAY_BORDER } },
    right: { style: 'thin', color: { rgb: C_GRAY_BORDER } }
  }

  const rows = []
  const merges = []

  // Row 0: Banner Title
  const r0 = new Array(totalColCount).fill('')
  r0[0] = 'SESSIONAL / LAB COURSE — STUDENT MARKS OVERVIEW & ASSESSMENT SHEET'
  rows.push(r0)
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalColCount - 1 } })

  // Helper for strings
  const resolveField = (val) => {
    if (!val) return ''
    if (typeof val === 'string') return val.trim()
    if (typeof val === 'number') return String(val)
    return (val.name || val.batchName || val.sectionName || val.semesterName || val.courseCode || '').trim()
  }

  // Row 1: Course Info
  const courseCode = resolveField(courseInfo.courseCode) || 'Lab Course'
  const courseName = resolveField(courseInfo.courseName || courseInfo.courseTitle) || ''
  const batchName = resolveField(courseInfo.batchName || courseInfo.batch) || 'All'
  const semesterName = resolveField(courseInfo.semesterName || courseInfo.semester) || 'All'
  const sectionName = resolveField(courseInfo.sectionName || courseInfo.section) || 'All'

  const r1 = new Array(totalColCount).fill('')
  r1[0] = `Course: ${courseCode} — ${courseName}  |  Batch: ${batchName}  |  Semester: ${semesterName}  |  Section: ${sectionName}`
  rows.push(r1)
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: totalColCount - 1 } })

  // Row 2: Metadata / Date
  const r2 = new Array(totalColCount).fill('')
  const exportDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  r2[0] = `Total Students: ${students.length}  |  Course Type: Sessional / Lab (100 Marks)  |  Generated on: ${exportDate}`
  rows.push(r2)
  merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: totalColCount - 1 } })

  // Row 3: Blank separator
  rows.push(new Array(totalColCount).fill(''))

  // Header Rows:
  // Row 4 (Tier 1): Parent Components (STUDENT INFO, CPE, LAB REPORT, etc., OVERALL)
  // Row 5 (Tier 2): Sessions (Evaluation 1, Report 1, etc.)
  // Row 6 (Tier 3): Rubric Criteria (Problem Analysis 40%, etc.)
  // Row 7 (Tier 4): Mapped CO (CO1, CO2, etc.)
  // Row 8 (Tier 5): Max Marks row
  const r4 = new Array(totalColCount).fill('')
  const r5 = new Array(totalColCount).fill('')
  const r6 = new Array(totalColCount).fill('')
  const r7 = new Array(totalColCount).fill('')
  const r8 = new Array(totalColCount).fill('')

  let cPtr = 0

  // Col 0 & 1: Roll ID & Student Name
  r4[cPtr] = 'STUDENT INFO'
  merges.push({ s: { r: 4, c: cPtr }, e: { r: 4, c: cPtr + 1 } })
  r5[cPtr] = 'Roll ID'; r5[cPtr + 1] = 'Student Name'
  merges.push({ s: { r: 5, c: cPtr }, e: { r: 8, c: cPtr } })
  merges.push({ s: { r: 5, c: cPtr + 1 }, e: { r: 8, c: cPtr + 1 } })
  cPtr += 2

  // Components
  tableStructure.forEach(comp => {
    let compColCount = 0
    comp.sessions.forEach(sess => { compColCount += sess.cols.length })
    if (compColCount === 0) return

    const compStart = cPtr
    r4[compStart] = `${comp.name.toUpperCase()} (${comp.maxMarks} MARKS)`
    if (compColCount > 1) {
      merges.push({ s: { r: 4, c: compStart }, e: { r: 4, c: compStart + compColCount - 1 } })
    }

    comp.sessions.forEach(sess => {
      const sessStart = cPtr
      const sessColCount = sess.cols.length

      r5[sessStart] = sess.title
      if (sessColCount > 1) {
        merges.push({ s: { r: 5, c: sessStart }, e: { r: 5, c: sessStart + sessColCount - 1 } })
      }

      // CO Mapping row
      r7[sessStart] = sess.co || comp.co || '-'
      if (sessColCount > 1) {
        merges.push({ s: { r: 7, c: sessStart }, e: { r: 7, c: sessStart + sessColCount - 1 } })
      }

      sess.cols.forEach((col, ci) => {
        const curCol = sessStart + ci
        r6[curCol] = col.label
        r8[curCol] = col.maxScore !== undefined ? String(col.maxScore) : String(sess.perEvalMax || comp.maxMarks)
      })

      cPtr += sessColCount
    })
  })

  // Overall Performance Header
  const overallStart = cPtr
  r4[overallStart] = 'OVERALL PERFORMANCE (100 MARKS)'
  merges.push({ s: { r: 4, c: overallStart }, e: { r: 4, c: overallStart + overallSpan - 1 } })

  r5[overallStart]     = 'Total'
  r5[overallStart + 1] = '%'
  r5[overallStart + 2] = 'Grade'
  r5[overallStart + 3] = 'CGPA'
  r5[overallStart + 4] = 'Status'

  merges.push({ s: { r: 5, c: overallStart }, e: { r: 7, c: overallStart } })
  merges.push({ s: { r: 5, c: overallStart + 1 }, e: { r: 7, c: overallStart + 1 } })
  merges.push({ s: { r: 5, c: overallStart + 2 }, e: { r: 7, c: overallStart + 2 } })
  merges.push({ s: { r: 5, c: overallStart + 3 }, e: { r: 7, c: overallStart + 3 } })
  merges.push({ s: { r: 5, c: overallStart + 4 }, e: { r: 7, c: overallStart + 4 } })

  r8[overallStart]     = '100'
  r8[overallStart + 1] = '100%'
  r8[overallStart + 2] = 'Letter'
  r8[overallStart + 3] = '4.00'
  r8[overallStart + 4] = 'Pass/Fail'

  rows.push(r4, r5, r6, r7, r8)

  // Student Data Rows
  const dataStartRowIdx = rows.length
  studentRows.forEach((sr, idx) => {
    const r = new Array(totalColCount).fill('')
    let ptr = 0

    r[ptr++] = sr.roll
    r[ptr++] = sr.name

    const curRowIdx = dataStartRowIdx + idx

    tableStructure.forEach(comp => {
      comp.sessions.forEach(sess => {
        const sessStart = ptr
        const sessColCount = sess.cols.length
        const sessScoreData = sr.scores?.[comp.key]?.[sess.evalNum]

        if (sessScoreData?.isMerged && sessColCount > 1) {
          // Merged single total mark across criteria columns
          r[sessStart] = sessScoreData.totalScore
          merges.push({ s: { r: curRowIdx, c: sessStart }, e: { r: curRowIdx, c: sessStart + sessColCount - 1 } })
          ptr += sessColCount
        } else {
          sess.cols.forEach(col => {
            const val = sr.colMarks?.[col.id]
            r[ptr++] = val !== undefined ? val : 0
          })
        }
      })
    })

    r[ptr++] = sr.totalMark
    r[ptr++] = `${sr.percentage}%`
    r[ptr++] = sr.grade
    r[ptr++] = sr.gp.toFixed(2)
    r[ptr++] = sr.grade !== 'F' ? 'PASS' : 'FAIL'

    rows.push(r)
  })

  // Summary Row: Class Average
  const summaryRowIdx = rows.length
  const sumRow = new Array(totalColCount).fill('')
  sumRow[0] = 'CLASS AVERAGE'
  merges.push({ s: { r: summaryRowIdx, c: 0 }, e: { r: summaryRowIdx, c: 1 } })

  let sPtr = 2
  tableStructure.forEach(comp => {
    comp.sessions.forEach(sess => {
      sess.cols.forEach(col => {
        const avg = summaryStats.colAverages?.[col.id]
        sumRow[sPtr++] = avg !== undefined ? avg.toFixed(1) : '-'
      })
    })
  })

  sumRow[sPtr++] = (summaryStats.avgTotal || 0).toFixed(1)
  sumRow[sPtr++] = `${(summaryStats.avgPct || 0).toFixed(1)}%`
  sumRow[sPtr++] = summaryStats.avgGrade || '-'
  sumRow[sPtr++] = (summaryStats.avgGPA || 0).toFixed(2)
  sumRow[sPtr++] = `Pass: ${(summaryStats.passRate || 0).toFixed(0)}%`

  rows.push(sumRow)

  // Build Worksheet
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = merges

  // Apply Beautiful Styling to Worksheet Cells
  // Range
  const range = XLSX.utils.decode_range(ws['!ref'] || `A1:Z${rows.length}`)

  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C })
      if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' }
      const cell = ws[cellRef]

      // Format roll ID as text explicitly to preserve leading zeros
      if (R >= dataStartRowIdx && R < summaryRowIdx && C === 0) {
        cell.t = 's'
        cell.v = String(cell.v)
      }

      // Default styling
      cell.s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: C_DARK_TEXT } },
        alignment: { vertical: 'center', horizontal: 'center' },
        border: borderThin
      }

      // Row 0: Title Banner
      if (R === 0) {
        cell.s = {
          fill: { fgColor: { rgb: C_DARK_EMERALD } },
          font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: C_WHITE } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Row 1 & 2: Sub-banners
      else if (R === 1 || R === 2) {
        cell.s = {
          fill: { fgColor: { rgb: C_MID_EMERALD } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_MINT_HEADER } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Row 3: Blank separator
      else if (R === 3) {
        cell.s = { fill: { fgColor: { rgb: C_WHITE } } }
      }
      // Row 4: Tier-1 Parent Header
      else if (R === 4) {
        cell.s = {
          fill: { fgColor: { rgb: C_DARK_EMERALD } },
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: C_WHITE } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: borderThin
        }
      }
      // Row 5: Sessions Header
      else if (R === 5) {
        cell.s = {
          fill: { fgColor: { rgb: C_MINT_HEADER } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_EMERALD } },
          alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
          border: borderThin
        }
      }
      // Row 6: Sub-Criteria Header (Rotated text if criterion name)
      else if (R === 6) {
        cell.s = {
          fill: { fgColor: { rgb: 'E6F4EA' } },
          font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: C_DARK_TEXT } },
          alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
          border: borderThin
        }
      }
      // Row 7: CO Row
      else if (R === 7) {
        cell.s = {
          fill: { fgColor: { rgb: C_MINT_HEADER } },
          font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: C_MID_EMERALD } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: borderThin
        }
      }
      // Row 8: Max Marks Row
      else if (R === 8) {
        cell.s = {
          fill: { fgColor: { rgb: 'D1E7DD' } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_EMERALD } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: borderThin
        }
      }
      // Data Rows
      else if (R >= dataStartRowIdx && R < summaryRowIdx) {
        const isAlt = (R - dataStartRowIdx) % 2 === 1
        const bg = isAlt ? C_LIGHT_ROW_ALT : C_WHITE

        // Roll ID
        if (C === 0) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Student Name
        else if (C === 1) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'left' },
            border: borderThin
          }
        }
        // Overall Total & %
        else if (C === overallStart || C === overallStart + 1) {
          cell.s = {
            fill: { fgColor: { rgb: 'ECFDF5' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_EMERALD } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Grade & GP
        else if (C === overallStart + 2 || C === overallStart + 3) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Pass/Fail Pill
        else if (C === overallStart + 4) {
          const isPass = String(cell.v).toUpperCase().includes('PASS')
          cell.s = {
            fill: { fgColor: { rgb: isPass ? C_PASS_BG : C_FAIL_BG } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: isPass ? C_PASS_FG : C_FAIL_FG } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Marks Cells
        else {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
      }
      // Summary Row
      else if (R === summaryRowIdx) {
        cell.s = {
          fill: { fgColor: { rgb: C_SUMMARY_BG } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_EMERALD } },
          alignment: { vertical: 'center', horizontal: C === 0 ? 'left' : 'center' },
          border: {
            top: { style: 'medium', color: { rgb: C_MID_EMERALD } },
            bottom: { style: 'medium', color: { rgb: C_MID_EMERALD } },
            left: { style: 'thin', color: { rgb: C_GRAY_BORDER } },
            right: { style: 'thin', color: { rgb: C_GRAY_BORDER } }
          }
        }
      }
    }
  }

  // Column Widths
  const colWidths = new Array(totalColCount).fill({ wch: 11 })
  colWidths[0] = { wch: 17 } // Roll ID
  colWidths[1] = { wch: 28 } // Student Name
  colWidths[overallStart] = { wch: 10 } // Total
  colWidths[overallStart + 1] = { wch: 9 } // %
  colWidths[overallStart + 2] = { wch: 9 } // Grade
  colWidths[overallStart + 3] = { wch: 9 } // CGPA
  colWidths[overallStart + 4] = { wch: 14 } // Status

  ws['!cols'] = colWidths

  // Set Row Heights
  ws['!rows'] = [
    { hpt: 30 }, // Row 0
    { hpt: 20 }, // Row 1
    { hpt: 18 }, // Row 2
    { hpt: 10 }, // Row 3
    { hpt: 24 }, // Row 4 (Tier 1)
    { hpt: 24 }, // Row 5 (Tier 2)
    { hpt: 45 }, // Row 6 (Tier 3 - rotated criteria)
    { hpt: 20 }, // Row 7 (Tier 4 - CO)
    { hpt: 20 }, // Row 8 (Tier 5 - Max marks)
  ]

  // Append sheet and trigger download
  XLSX.utils.book_append_sheet(wb, ws, 'Lab Student Table')

  const safeFileName = `${courseCode}_Lab_Student_Table_${exportDate.replace(/ /g, '_')}.xlsx`
  XLSX.writeFile(wb, safeFileName)
}
