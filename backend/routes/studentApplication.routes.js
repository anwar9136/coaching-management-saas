import express from "express";
import studentApplicationController from "../controller/studentApplicationController.js";
import { protect, restrictTo } from "../middleware/authMiddleware.js";

const router = express.Router();

// Every endpoint requires an authenticated admin user
router.use(protect, restrictTo("admin"));

router.get("/", studentApplicationController.getStudentApplications);
router.get("/:id", studentApplicationController.getStudentApplicationById);
router.patch("/:id/approve", studentApplicationController.approveStudentApplication);
router.patch("/:id/reject", studentApplicationController.rejectStudentApplication);

export default router;
