import React, { useState } from 'react';
import {
  Upload, CheckCircle, Send, Sparkles, ArrowRight, MapPin, FileText, X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LocationSelect from '../components/LocationSelect';
import { CUSTOM_LOCATION } from '../constants/locations';
import { uploadsApi, resolveUploadUrl } from '../services/api';

export const ReportProblem = ({ onSubmitComplaint, onNavigate }) => {
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [isManualAddress, setIsManualAddress] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Furniture',
    location: '',
    customLocation: '',
    addressBuilding: '',
    addressFloor: '',
    addressRoom: '',
    addressLandmark: '',
    addressDirections: '',
    description: '',
    photoName: '',
    photoUrl: ''
  });

  const getRecommendedPriority = () => {
    const text = (form.title + ' ' + form.description + ' ' + form.addressLandmark).toLowerCase();
    if (
      text.includes('spark') || text.includes('exposed wire') || text.includes('shock') ||
      text.includes('short circuit') || text.includes('fire') || text.includes('smoke') ||
      text.includes('danger') || text.includes('flood') || text.includes('burst') ||
      text.includes('heavy leak') || text.includes('sewage') || text.includes('ceiling crack')
    ) {
      return { priority: 'High', reason: 'Safety hazard, electrical spark, or major facility impairment detected' };
    }
    if (
      text.includes('broken chair') || text.includes('broken desk') || text.includes('bench') ||
      text.includes('projector') || text.includes('door lock') || text.includes('fan not working') ||
      form.category === 'Electrical' || form.category === 'Plumbing'
    ) {
      return { priority: 'Moderate', reason: 'Classroom fixture, plumbing, or operational equipment affecting campus use' };
    }
    return { priority: 'Low', reason: 'Routine cleaning, cosmetic upkeep, or non-urgent waste collection' };
  };

  const recommendation = getRecommendedPriority();

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const res = await uploadsApi.upload(file);
      setForm((prev) => ({
        ...prev,
        photoName: res.original_name || file.name,
        photoUrl: res.url
      }));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to upload attachment. Allowed: PNG, JPG, WEBP, PDF.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || uploadingFile) return;

    if (!form.title.trim() || !form.description.trim()) {
      alert('Please fill in all mandatory fields (Title, Description).');
      return;
    }

    if (isManualAddress) {
      if (!form.addressBuilding.trim()) { alert('Building / Block is required for manual address entry.'); return; }
      if (!form.addressFloor.trim()) { alert('Floor is required for manual address entry.'); return; }
      if (!form.addressLandmark.trim()) { alert('Specific Area / Landmark is required for manual address entry.'); return; }
    } else {
      if (!form.location) {
        alert("Please select a Campus Location from the dropdown or click 'Enter Address Manually'.");
        return;
      }
      if (form.location === CUSTOM_LOCATION && !form.customLocation.trim()) {
        alert("Please specify the exact location (e.g. Sports Ground) when 'Other' is selected.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        location: isManualAddress ? '' : form.location,
        custom_location: (!isManualAddress && form.location === CUSTOM_LOCATION) ? form.customLocation : null,
        is_manual_address: isManualAddress,
        address_building: isManualAddress ? form.addressBuilding.trim() : null,
        address_floor: isManualAddress ? form.addressFloor.trim() : null,
        address_room: isManualAddress ? form.addressRoom.trim() : null,
        address_landmark: isManualAddress ? form.addressLandmark.trim() : null,
        address_directions: isManualAddress ? form.addressDirections.trim() : null,
        description: form.description,
        user_name: user?.name || 'Campus Student',
        photo_url: form.photoUrl || null,
        photo_filename: form.photoUrl || form.photoName || null
      };

      const created = await onSubmitComplaint(payload);
      setSubmittedComplaint(created);
      setForm({
        title: '',
        category: 'Furniture',
        location: '',
        customLocation: '',
        addressBuilding: '',
        addressFloor: '',
        addressRoom: '',
        addressLandmark: '',
        addressDirections: '',
        description: '',
        photoName: '',
        photoUrl: ''
      });
      setIsManualAddress(false);
    } catch (err) {
      alert('Error submitting complaint: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="report-problem-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">CAMPUS GRIEVANCE PORTAL</span>
          <h1>Report a Campus Problem</h1>
          <p>Submit maintenance complaints for classrooms, labs, hostels, electrical fixtures, or waste disposal.</p>
        </div>
      </div>

      {submittedComplaint ? (
        <div className="panel success-submission-card">
          <div className="success-icon-wrap">
            <CheckCircle size={44} />
          </div>
          <h2>Complaint Submitted Successfully!</h2>
          <p>
            Your unique Complaint ID is <strong className="complaint-id-tag">{submittedComplaint.id}</strong>.
          </p>
          <p className="field-hint">
            Current Verification Status: <strong>{submittedComplaint.verification_status || 'Submitted'}</strong> — An administrator will verify your complaint before maintenance dispatch.
          </p>
          <div className="success-actions">
            <button className="primary-button" onClick={() => setSubmittedComplaint(null)}>
              Submit Another Complaint
            </button>
            <button className="secondary-button" onClick={() => onNavigate('Complaints')}>
              View Complaint History <ArrowRight size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="report-layout-grid">
          <form className="panel form-panel" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Issue Title <span className="req">*</span></label>
              <input
                type="text"
                required
                placeholder="e.g. Broken bench leg in Lecture Hall 3, or Pipe leak in Block C"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Category <span className="req">*</span></label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Furniture">Furniture (Desks, Chairs, Podiums)</option>
                <option value="Electrical">Electrical (Switches, Lights, Fans, Wiring)</option>
                <option value="Plumbing">Plumbing (Pipes, Taps, Restrooms)</option>
                <option value="Waste">Waste Management (Compost, Dustbins, E-waste)</option>
                <option value="Infrastructure">Infrastructure (Doors, Windows, Walls, Stairs)</option>
                <option value="Other">Other / General Facility</option>
              </select>
            </div>

            <div className="form-group location-entry-group">
              <div className="location-header-row">
                <label>Location / Building / Room <span className="req">*</span></label>
                {!isManualAddress ? (
                  <button
                    type="button"
                    className="toggle-manual-btn"
                    onClick={() => setIsManualAddress(true)}
                  >
                    <MapPin size={13} /> + Enter Building / Room / Floor
                  </button>
                ) : (
                  <button
                    type="button"
                    className="toggle-manual-btn active"
                    onClick={() => setIsManualAddress(false)}
                  >
                    &larr; Switch back to standard dropdown
                  </button>
                )}
              </div>

              {!isManualAddress ? (
                <LocationSelect
                  id="report-location"
                  value={form.location}
                  onLocationChange={(loc) => setForm({ ...form, location: loc, customLocation: loc === CUSTOM_LOCATION ? form.customLocation : '' })}
                  customValue={form.customLocation}
                  onCustomChange={(txt) => setForm({ ...form, customLocation: txt })}
                  required
                />
              ) : (
                <div className="manual-address-card-form">
                  <div className="manual-address-hint">
                    Provide precise building, floor, room, and landmark details for maintenance dispatch:
                  </div>
                  <div className="manual-inputs-grid">
                    <div className="form-group">
                      <label>Building / Block <span className="req">*</span></label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. ECE Block, Central Workshop"
                        value={form.addressBuilding}
                        onChange={(e) => setForm({ ...form, addressBuilding: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Floor <span className="req">*</span></label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Ground Floor, 2nd Floor"
                        value={form.addressFloor}
                        onChange={(e) => setForm({ ...form, addressFloor: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Room / Department <span className="opt-tag">(Optional)</span></label>
                      <input
                        type="text"
                        placeholder="e.g. Room 204, Seminar Hall 1"
                        value={form.addressRoom}
                        onChange={(e) => setForm({ ...form, addressRoom: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Specific Area / Landmark <span className="req">*</span></label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Near Water Cooler"
                        value={form.addressLandmark}
                        onChange={(e) => setForm({ ...form, addressLandmark: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-group manual-directions-group">
                    <label>Additional Directions <span className="opt-tag">(Optional)</span></label>
                    <input
                      type="text"
                      placeholder="e.g. Enter through East staircase, second door on the left"
                      value={form.addressDirections}
                      onChange={(e) => setForm({ ...form, addressDirections: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="form-group">
              <label>Detailed Description of Damage / Issue <span className="req">*</span></label>
              <textarea
                rows="4"
                required
                placeholder="Please describe the extent of damage, when it started, safety risks, or items affected..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Upload Supporting Image or Document <span className="opt-tag">(Optional)</span></label>
              <div className="file-upload-box">
                <Upload size={22} />
                <span>
                  {uploadingFile
                    ? 'Uploading file...'
                    : (form.photoName || 'Click to upload photo or PDF evidence (JPG, PNG, WEBP, PDF, max 10MB)')}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handlePhotoUpload}
                />
              </div>
              {form.photoUrl && (
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
                  {form.photoUrl.toLowerCase().endsWith('.pdf') ? (
                    <span className="info-chip"><FileText size={14} /> {form.photoName}</span>
                  ) : (
                    <img
                      src={resolveUploadUrl(form.photoUrl)}
                      alt="Uploaded preview"
                      style={{ width: 88, height: 64, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }}
                    />
                  )}
                  <button
                    type="button"
                    className="secondary-button small-btn"
                    onClick={() => setForm((p) => ({ ...p, photoName: '', photoUrl: '' }))}
                  >
                    <X size={13} /> Remove
                  </button>
                </div>
              )}
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="primary-button submit-btn"
                disabled={isSubmitting || uploadingFile}
              >
                <Send size={16} />
                {isSubmitting ? 'Submitting Complaint...' : 'Submit Complaint'}
              </button>
            </div>
          </form>

          <aside className="report-guidance-col">
            <div className="panel guidance-card">
              <div className="guidance-header">
                <Sparkles size={18} color="#2563eb" />
                <h3>Verification &amp; Priority Guide</h3>
              </div>
              <p className="guidance-intro">
                Every submitted complaint receives a unique tracking ID and is verified by the Campus Admin before dispatch:
              </p>

              <div className={`detected-priority-box priority-${recommendation.priority.toLowerCase()}`}>
                <div className="detected-label">ESTIMATED URGENCY</div>
                <div className="detected-val">{recommendation.priority}</div>
                <div className="detected-reason">{recommendation.reason}</div>
              </div>

              <div className="priority-rubric">
                <div className="rubric-item">
                  <span className="dot critical"></span>
                  <div><strong>High:</strong> Safety hazards, exposed wiring, severe leaks, or urgent disruptions.</div>
                </div>
                <div className="rubric-item">
                  <span className="dot medium"></span>
                  <div><strong>Moderate:</strong> Broken benches, classroom fixtures, fans, or standard plumbing.</div>
                </div>
                <div className="rubric-item">
                  <span className="dot low"></span>
                  <div><strong>Low:</strong> Routine bin clearance, minor paint scuffs, non-urgent upkeep.</div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

export default ReportProblem;
