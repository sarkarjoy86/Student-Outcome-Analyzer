/**
 * LabReportEntry — Reuses LabCPEEntry with componentKey='labReport'
 * Shows 'Report 1', 'Report 2', etc., and filters for active Lab Report sessions
 */
import LabCPEEntry from './LabCPEEntry'

export default function LabReportEntry({ offering, students, onMarksSaved }) {
  return (
    <LabCPEEntry
      offering={offering}
      students={students}
      componentKey="labReport"
      componentLabel="Lab Report"
      onMarksSaved={onMarksSaved}
    />
  )
}
