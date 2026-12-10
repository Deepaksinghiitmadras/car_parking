import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { VehicleType } from '@parkingspot/shared';

@Injectable()
export class VehiclesService {
  constructor(private readonly db: DatabaseService) {}

  async listForCustomer(customerId: string) {
    const res = await this.db.query(
      `SELECT * FROM vehicles WHERE customer_id = $1 ORDER BY created_at DESC`,
      [customerId],
    );
    return res.rows;
  }

  async addForCustomer(
    customerId: string,
    body: {
      registrationNumber: string;
      make?: string;
      model?: string;
      vehicleType: VehicleType;
      colour?: string;
    },
  ) {
    const res = await this.db.query(
      `INSERT INTO vehicles (customer_id, registration_number, make, model, vehicle_type, colour)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        customerId,
        body.registrationNumber.trim().toUpperCase(),
        body.make?.trim() || null,
        body.model?.trim() || null,
        body.vehicleType,
        body.colour?.trim() || null,
      ],
    );
    return res.rows[0];
  }

  async deleteForCustomer(customerId: string, vehicleId: string) {
    const res = await this.db.query(
      `DELETE FROM vehicles WHERE id = $1 AND customer_id = $2 RETURNING id`,
      [vehicleId, customerId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Vehicle not found');
    }
    return { deleted: true };
  }
}
