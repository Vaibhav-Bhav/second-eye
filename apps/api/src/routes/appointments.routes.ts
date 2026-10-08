import { Router } from 'express';
import { createAppointment, listAppointments } from '../controllers/appointments.controller';

const router = Router();

router.post('/', createAppointment);
router.get('/', listAppointments);

export default router;
