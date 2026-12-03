const mongoose = require('mongoose');

// Location History Schema storing chronological GPS breadcrumbs for each member
const locationHistorySchema = new mongoose.Schema(
  {
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      default: null,
      index: true
    },
    latitude: {
      type: Number,
      required: true
    },
    longitude: {
      type: Number,
      required: true
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: false
  }
);

locationHistorySchema.index({ memberId: 1, recordedAt: 1 });

const LocationHistory = mongoose.model('LocationHistory', locationHistorySchema);
module.exports = LocationHistory;
