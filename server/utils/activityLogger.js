import RecentActivity from '../models/RecentActivity.js'

export async function logActivity(courseOfferingIdOrObj, teacherId, action, description) {
  try {
    let offeringId = courseOfferingIdOrObj
    let tId = teacherId
    let act = action
    let desc = description

    if (courseOfferingIdOrObj && typeof courseOfferingIdOrObj === 'object') {
      offeringId = courseOfferingIdOrObj.courseOfferingId || courseOfferingIdOrObj.courseOffering || courseOfferingIdOrObj.offeringId
      tId = courseOfferingIdOrObj.teacherId || courseOfferingIdOrObj.user || courseOfferingIdOrObj.userId
      act = courseOfferingIdOrObj.action || courseOfferingIdOrObj.title || courseOfferingIdOrObj.type || 'Activity'
      desc = courseOfferingIdOrObj.description || courseOfferingIdOrObj.msg || act
    }

    if (!offeringId || !tId) {
      console.warn('Logging skipped: courseOfferingId or teacherId missing', { offeringId, tId })
      return
    }
    await RecentActivity.create({
      courseOfferingId: offeringId,
      teacherId: tId,
      action: act,
      description: desc
    })
  } catch (error) {
    console.error('Failed to log activity:', error)
  }
}
