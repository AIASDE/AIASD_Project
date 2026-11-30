const eligibilityService = require('./eligibility.service');
const { AppError } = require('../../middleware/errorHandler');

class EligibilityController {
  async getDonorEligibility(req, res, next) {
    try {
      const { donor_id } = req.params;
      const { component } = req.query;

      // Object-Level Authorization (IDOR Prevention):
      // Donors can ONLY inspect their own eligibility status
      if (req.user && req.user.role === 'DONOR' && req.user.userId !== donor_id) {
        throw new AppError('Unauthorized: Donors can only view their own eligibility status', 403, 'FORBIDDEN');
      }

      // Requesters (HOSPITAL / PATIENT) cannot directly inspect individual donor medical eligibility
      if (req.user && (req.user.role === 'HOSPITAL' || req.user.role === 'PATIENT')) {
        throw new AppError('Unauthorized: Requesters cannot access individual donor eligibility records', 403, 'FORBIDDEN');
      }

      const status = await eligibilityService.calculateEligibility(donor_id, component || 'WHOLE_BLOOD');
      return res.status(200).json({
        success: true,
        data: status
      });
    } catch (err) {
      next(err);
    }
  }

  async evaluateCustomDonor(req, res, next) {
    try {
      const { donor, component } = req.body;
      const status = eligibilityService.evaluateRules(donor, component || 'WHOLE_BLOOD');
      return res.status(200).json({
        success: true,
        data: status
      });
    } catch (err) {
      next(err);
    }
  }

  async getActiveRules(req, res, next) {
    try {
      const rules = await eligibilityService.getActiveRules();
      return res.status(200).json({
        success: true,
        data: rules
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new EligibilityController();
