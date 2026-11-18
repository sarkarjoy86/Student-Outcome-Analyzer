import * as XLSX from 'xlsx-js-style'

/**
 * Export the complete Lab Marksheet to a beautifully styled Excel workbook (.xlsx).
 * Styled to match the BAIUST OBE Student Table Excel format.
 */
export function exportLabMarksheetToExcel({
  courseInfo = {},
  students = [], // Array of [sid, studentData]
  enabledComponents = [], // Array of component configs { key, name, maxMarks }
  componentLabels = {},
  summaryStats = {},
  getGrade
}) {
  if (!students || students.length === 0) {
    alert('No student marks records available to export.')
    return
  }

  const wb = XLSX.utils.book_new()

  // Calculate total columns: 2 (Roll ID, Name) + components.length + 4 (Total, Grade, GP, Status)
  const totalColCount = 2 + enabledComponents.length + 4
  const overallStart = 2 + enabledComponents.length

  // Palettes for xlsx-js-style (Hex RGB)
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

  // Helper to resolve string field
  const resolveField = (val) => {
    if (!val) return ''
    if (typeof val === 'string') return val.trim()
    if (typeof val === 'number') return String(val)
    return (val.name || val.batchName || val.sectionName || val.semesterName || val.courseCode || '').trim()
  }

  const courseCode = resolveField(courseInfo.courseCode) || 'Lab Course'
  const courseName = resolveField(courseInfo.courseName || courseInfo.courseTitle) || ''
  const batchName = resolveField(courseInfo.batchName || courseInfo.batch) || 'All'
  const semesterName = resolveField(courseInfo.semesterName || courseInfo.semester) || 'All'
  const sectionName = resolveField(courseInfo.sectionName || courseInfo.section) || 'All'
  const exportDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  // Row 0: Institutional Title
  const r0 = new Array(totalColCount).fill('')
  r0[0] = 'BANGLADESH ARMY INTERNATIONAL UNIVERSITY OF SCIENCE & TECHNOLOGY (BAIUST)'
  rows.push(r0)
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalColCount - 1 } })

  // Row 1: Document Subtitle
  const r1 = new Array(totalColCount).fill('')
  r1[0] = 'OFFICIAL LAB MARKSHEET & CONTINUOUS ASSESSMENT TABULATION'
  rows.push(r1)
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: totalColCount - 1 } })

  // Row 2: Course Metadata
  const r2 = new Array(totalColCount).fill('')
  r2[0] = `Course: ${courseCode} — ${courseName}  |  Batch: ${batchName}  |  Semester: ${semesterName}  |  Section: ${sectionName}`
  rows.push(r2)
  merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: totalColCount - 1 } })

  // Row 3: Summary details
  const r3 = new Array(totalColCount).fill('')
  r3[0] = `Total Students: ${students.length}  |  Course Type: Sessional / Practical  |  Date: ${exportDate}`
  rows.push(r3)
  merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: totalColCount - 1 } })

  // Row 4: Empty spacer row
  rows.push(new Array(totalColCount).fill(''))

  // Row 5: Column Headers
  const r5 = new Array(totalColCount).fill('')
  r5[0] = 'Roll ID'
  r5[1] = 'Student Name'

  enabledComponents.forEach((comp, idx) => {
    const label = componentLabels[comp.key] || comp.name || comp.key
    r5[2 + idx] = `${label} (${comp.maxMarks})`
  })

  r5[overallStart]     = 'Total (100)'
  r5[overallStart + 1] = 'Grade'
  r5[overallStart + 2] = 'GP'
  r5[overallStart + 3] = 'Status'
  rows.push(r5)

  const headerRowIdx = 5

  // Student Data Rows
  students.forEach(([, s]) => {
    const row = new Array(totalColCount).fill('')
    row[0] = String(s.roll || '') // Keep as string to preserve leading zero
    row[1] = String(s.name || '')

    enabledComponents.forEach((comp, cIdx) => {
      const score = s.componentScores?.[comp.key] ?? 0
      row[2 + cIdx] = Number(Number(score).toFixed(1))
    })

    const total = Number(Number(s.totalMark || 0).toFixed(1))
    const { grade, gp } = getGrade(total)
    const isPassed = total >= 40

    row[overallStart]     = total
    row[overallStart + 1] = grade
    row[overallStart + 2] = Number(gp.toFixed(2))
    row[overallStart + 3] = isPassed ? 'Pass' : 'Fail'

    rows.push(row)
  })

  // Summary Row (Averages)
  const summaryRow = new Array(totalColCount).fill('')
  summaryRow[0] = 'Class Average'
  summaryRow[1] = `${students.length} Students`

  enabledComponents.forEach((comp, cIdx) => {
    const totalCompScore = students.reduce((acc, [, s]) => acc + (s.componentScores?.[comp.key] || 0), 0)
    const avgComp = students.length > 0 ? (totalCompScore / students.length) : 0
    summaryRow[2 + cIdx] = Number(avgComp.toFixed(1))
  })

  const totals = students.map(([, s]) => s.totalMark || 0)
  const avgTotal = totals.length > 0 ? (totals.reduce((a, b) => a + b, 0) / totals.length) : 0
  const passedCount = totals.filter(t => t >= 40).length
  const passRate = totals.length > 0 ? Math.round((passedCount / totals.length) * 100) : 0
  const gps = students.map(([, s]) => getGrade(s.totalMark || 0).gp)
  const avgGP = gps.length > 0 ? (gps.reduce((a, b) => a + b, 0) / gps.length) : 0

  summaryRow[overallStart]     = Number(avgTotal.toFixed(1))
  summaryRow[overallStart + 1] = '-'
  summaryRow[overallStart + 2] = Number(avgGP.toFixed(2))
  summaryRow[overallStart + 3] = `Pass: ${passRate}%`

  rows.push(summaryRow)
  const summaryRowIdx = rows.length - 1

  // Create Worksheet
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = merges

  // Apply Cell Styling
  for (let R = 0; R < rows.length; ++R) {
    for (let C = 0; C < totalColCount; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C })
      if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' }
      const cell = ws[cellRef]

      // Institutional Banner (Row 0)
      if (R === 0) {
        cell.s = {
          fill: { fgColor: { rgb: C_DARK_EMERALD } },
          font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: C_WHITE } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Subtitle (Row 1)
      else if (R === 1) {
        cell.s = {
          fill: { fgColor: { rgb: C_MID_EMERALD } },
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: C_WHITE } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Course Info (Row 2)
      else if (R === 2) {
        cell.s = {
          fill: { fgColor: { rgb: C_MINT_HEADER } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_EMERALD } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Date / Count (Row 3)
      else if (R === 3) {
        cell.s = {
          fill: { fgColor: { rgb: C_SUMMARY_BG } },
          font: { name: 'Calibri', sz: 9.5, color: { rgb: C_LIGHT_GREEN } },
          alignment: { vertical: 'center', horizontal: 'center' }
        }
      }
      // Header Row (Row 5)
      else if (R === headerRowIdx) {
        const isOverall = C >= overallStart
        cell.s = {
          fill: { fgColor: { rgb: isOverall ? C_DARK_EMERALD : C_MID_EMERALD } },
          font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: C_WHITE } },
          alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
          border: {
            top: { style: 'medium', color: { rgb: C_DARK_EMERALD } },
            bottom: { style: 'medium', color: { rgb: C_DARK_EMERALD } },
            left: { style: 'thin', color: { rgb: C_WHITE } },
            right: { style: 'thin', color: { rgb: C_WHITE } }
          }
        }
      }
      // Student Data Rows
      else if (R > headerRowIdx && R < summaryRowIdx) {
        const isAlt = (R - headerRowIdx) % 2 === 0
        const bg = isAlt ? C_LIGHT_ROW_ALT : C_WHITE

        // Roll ID
        if (C === 0) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
          cell.t = 's' // force string to preserve leading zeroes
        }
        // Student Name
        else if (C === 1) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'left' },
            border: borderThin
          }
        }
        // Total Marks
        else if (C === overallStart) {
          cell.s = {
            fill: { fgColor: { rgb: 'ECFDF5' } },
            font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: C_DARK_EMERALD } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Grade & GP
        else if (C === overallStart + 1 || C === overallStart + 2) {
          cell.s = {
            fill: { fgColor: { rgb: bg } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: C_DARK_TEXT } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Status Pill (Pass/Fail)
        else if (C === overallStart + 3) {
          const isPass = String(cell.v).toUpperCase().includes('PASS')
          cell.s = {
            fill: { fgColor: { rgb: isPass ? C_PASS_BG : C_FAIL_BG } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: isPass ? C_PASS_FG : C_FAIL_FG } },
            alignment: { vertical: 'center', horizontal: 'center' },
            border: borderThin
          }
        }
        // Component Scores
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
          alignment: { vertical: 'center', horizontal: C <= 1 ? 'left' : 'center' },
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
  const colWidths = new Array(totalColCount).fill({ wch: 14 })
  colWidths[0] = { wch: 18 } // Roll ID
  colWidths[1] = { wch: 30 } // Student Name
  colWidths[overallStart]     = { wch: 14 } // Total
  colWidths[overallStart + 1] = { wch: 10 } // Grade
  colWidths[overallStart + 2] = { wch: 10 } // GP
  colWidths[overallStart + 3] = { wch: 14 } // Status

  ws['!cols'] = colWidths

  // Set Row Heights
  ws['!rows'] = [
    { hpt: 28 }, // Row 0 (Banner)
    { hpt: 20 }, // Row 1 (Subtitle)
    { hpt: 18 }, // Row 2 (Metadata)
    { hpt: 16 }, // Row 3 (Date)
    { hpt: 8 },  // Row 4 (Spacer)
    { hpt: 26 }, // Row 5 (Headers)
  ]

  // Append sheet and trigger download
  XLSX.utils.book_append_sheet(wb, ws, 'Lab Marksheet')

  const safeCourse = courseCode.replace(/[^a-zA-Z0-9_-]/g, '_')
  const safeSec = sectionName.replace(/[^a-zA-Z0-9_-]/g, '_')
  const fileName = `Lab_Marksheet_${safeCourse}_Sec_${safeSec}.xlsx`
  XLSX.writeFile(wb, fileName)
}
