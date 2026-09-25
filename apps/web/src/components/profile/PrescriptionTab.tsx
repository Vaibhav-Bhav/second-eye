import { useState, useEffect } from 'react';
import { UploadCloud, FileText, Image as ImageIcon, Plus, Edit3 } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { toast } from 'sonner';
import { PrescriptionValuePicker } from '../ui/PrescriptionValuePicker';

export function PrescriptionTab() {
  const [activeTab, setActiveTab] = useState<'upload' | 'manual'>('upload');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prescriptionName, setPrescriptionName] = useState('');

  const [form, setForm] = useState({
    odSph: '', odCyl: '', odAxis: '', odAdd: '',
    osSph: '', osCyl: '', osAxis: '', osAdd: '',
    pd: ''
  });
  const [file, setFile] = useState<File | null>(null);
  const [activePicker, setActivePicker] = useState<{ field: keyof typeof form, type: 'sph_cyl' | 'axis' | 'add', title: string } | null>(null);

  const fetchPrescription = async () => {
    try {
      const data = await apiClient.get<any[]>('/profile/prescription');
      if (Array.isArray(data)) {
        setPrescriptions(data);
        if (data.length === 0) setShowAddForm(true);
      }
    } catch (err: any) {
      if (err.code !== 'NOT_FOUND' && err.code !== 'PRESCRIPTION_NOT_FOUND') {
        console.error(err);
      }
      setShowAddForm(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPrescription();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleManualSave = async () => {
    setIsSaving(true);
    try {
      if (editingId) {
        await apiClient.put(`/profile/prescription/${editingId}`, { details: form, name: prescriptionName });
        toast.success('Prescription updated successfully!');
      } else {
        await apiClient.post('/profile/prescription', { type: 'manual', details: form, name: prescriptionName });
        toast.success('Prescription saved successfully!');
      }
      fetchPrescription();
      setShowAddForm(false);
      setEditingId(null);
      setPrescriptionName('');
      setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save prescription');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUploadSave = async () => {
    if (!file) return toast.error('Please select a file to upload');
    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.append('prescriptionImage', file);
      formData.append('type', 'upload');
      
      const { supabase } = await import('../../lib/supabase');
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      
      const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';
      const res = await fetch(`${BASE_URL}/profile/prescription/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.message);

      toast.success('Prescription uploaded successfully!');
      fetchPrescription();
      setShowAddForm(false);
      setFile(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload prescription');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="p-10 text-center">Loading...</div>;

  return (
    <>
      <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">My Prescriptions</h2>
          <p className="text-gray-500 text-sm">Save your eye prescriptions for a faster checkout experience.</p>
        </div>
        {!showAddForm && (
          <button 
            onClick={() => {
              setEditingId(null);
              setPrescriptionName('');
              setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
              setActiveTab('upload');
              setShowAddForm(true);
            }}
            className="flex items-center gap-2 bg-[#5A0A2B] text-white px-4 py-2 rounded-md font-bold text-sm hover:bg-[#3D0324] transition-colors"
          >
            <Plus className="h-4 w-4" /> Add New
          </button>
        )}
      </div>

      {prescriptions.length > 0 && !showAddForm && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          {prescriptions.map((p) => (
            <div key={p.id} className="border border-gray-200 rounded-xl p-4 flex justify-between bg-white shadow-sm hover:border-gray-300 transition-colors">
              <div className="flex gap-4">
                <div className="h-16 w-16 bg-gray-50 rounded-lg flex items-center justify-center shrink-0 border border-gray-100 overflow-hidden">
                  {p.type === 'upload' ? (
                    p.imageUrl ? <img src={p.imageUrl} alt="Prescription" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-gray-400" />
                  ) : (
                    <FileText className="h-6 w-6 text-gray-400" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">
                    {p.name || 'Unnamed Prescription'}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mt-1">
                    {p.type === 'upload' ? 'Uploaded PDF' : 'Manual Entry'}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Added on {new Date(p.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </p>
                  {p.type === 'manual' && p.details && (
                    <p className="text-xs text-gray-700 mt-2 font-medium">
                      OD: {p.details.odSph || '0'} | OS: {p.details.osSph || '0'}
                    </p>
                  )}
                </div>
              </div>
              {p.type === 'manual' && (
                <button
                  onClick={() => {
                    setEditingId(p.id);
                    setForm(p.details);
                    setPrescriptionName(p.name || '');
                    setActiveTab('manual');
                    setShowAddForm(true);
                  }}
                  className="text-gray-400 hover:text-[#5A0A2B] transition-colors p-2 h-fit"
                  title="Edit Prescription"
                >
                  <Edit3 className="h-5 w-5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showAddForm && (
        <div className="bg-white border border-gray-100 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-900">{editingId ? 'Edit Prescription' : 'Add New Prescription'}</h3>
            {prescriptions.length > 0 && (
              <button 
                onClick={() => { 
                  setShowAddForm(false); 
                  setEditingId(null); 
                  setPrescriptionName('');
                  setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' }); 
                }} 
                className="text-sm font-medium text-gray-500 hover:text-gray-900"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-1">Prescription Name (Optional)</label>
            <input 
              type="text" 
              placeholder="e.g., Reading Glasses"
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm focus:border-[#5A0A2B] focus:ring-[#5A0A2B]"
              value={prescriptionName}
              onChange={(e) => setPrescriptionName(e.target.value)}
            />
          </div>
          
          {!editingId && (
            <div className="flex gap-4 mb-8 border-b border-gray-100 pb-4">
              <button 
                onClick={() => setActiveTab('upload')}
                className={`px-4 py-2 font-bold text-sm rounded-md transition-colors ${activeTab === 'upload' ? 'bg-[#5A0A2B] text-white' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                Upload Image
              </button>
              <button 
                onClick={() => setActiveTab('manual')}
                className={`px-4 py-2 font-bold text-sm rounded-md transition-colors ${activeTab === 'manual' ? 'bg-[#5A0A2B] text-white' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                Manual Entry
              </button>
            </div>
          )}

      {activeTab === 'upload' && (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-gray-900">Upload Prescription Image</h2>
          <p className="text-sm text-gray-500">Upload a clear photo of your doctor's slip. We'll verify it before processing your lenses.</p>
          
          <label className="mt-4 border-2 border-dashed border-gray-300 rounded-xl p-10 flex flex-col items-center justify-center bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
            <UploadCloud className="h-10 w-10 text-gray-400 mb-4" />
            <p className="text-sm font-medium text-gray-900">Click to upload or drag and drop</p>
            <p className="text-xs text-gray-500 mt-1">SVG, PNG, JPG or GIF (max. 5MB)</p>
            <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
          </label>
          {file && <p className="text-sm font-medium text-green-600">Selected: {file.name}</p>}

          <div className="flex justify-end pt-4">
            <button onClick={handleUploadSave} disabled={isSaving} className="rounded-md bg-[#5A0A2B] px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-[#3D0324] disabled:opacity-50">
              {isSaving ? 'Saving...' : 'Save Uploaded Prescription'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'manual' && (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Manual Entry</h2>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="p-3 text-sm font-bold text-gray-700 bg-gray-50 border border-gray-200">Eye</th>
                  <th className="p-3 text-sm font-bold text-gray-700 bg-gray-50 border border-gray-200">SPH (Sphere)</th>
                  <th className="p-3 text-sm font-bold text-gray-700 bg-gray-50 border border-gray-200">CYL (Cylinder)</th>
                  <th className="p-3 text-sm font-bold text-gray-700 bg-gray-50 border border-gray-200">Axis</th>
                  <th className="p-3 text-sm font-bold text-gray-700 bg-gray-50 border border-gray-200">ADD (Addition)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="p-3 border border-gray-200 font-bold text-gray-900 bg-gray-50 whitespace-nowrap">Right (OD)</td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'odSph', type: 'sph_cyl', title: 'Right Eye (OD) SPH' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.odSph || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'odCyl', type: 'sph_cyl', title: 'Right Eye (OD) CYL' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.odCyl || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'odAxis', type: 'axis', title: 'Right Eye (OD) AXIS' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.odAxis || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'odAdd', type: 'add', title: 'Right Eye (OD) ADD' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.odAdd || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                </tr>
                <tr>
                  <td className="p-3 border border-gray-200 font-bold text-gray-900 bg-gray-50 whitespace-nowrap">Left (OS)</td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'osSph', type: 'sph_cyl', title: 'Left Eye (OS) SPH' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.osSph || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'osCyl', type: 'sph_cyl', title: 'Left Eye (OS) CYL' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.osCyl || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'osAxis', type: 'axis', title: 'Left Eye (OS) AXIS' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.osAxis || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                  <td className="p-3 border border-gray-200">
                    <button onClick={() => setActivePicker({ field: 'osAdd', type: 'add', title: 'Left Eye (OS) ADD' })} className="w-full text-left border-none bg-transparent p-1 text-sm focus:outline-none min-h-[28px]">
                      {form.osAdd || <span className="text-gray-400">Select</span>}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="max-w-xs mt-6">
            <label className="block text-sm font-bold text-gray-900 mb-2">PD (Pupillary Distance)</label>
            <input 
              name="pd"
              value={form.pd}
              onChange={handleChange}
              type="text" 
              placeholder="e.g. 62" 
              className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" 
            />
            <p className="text-xs text-gray-500 mt-1.5">Average adult PD is between 54 and 74 mm.</p>
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-100 gap-3">
            {editingId && (
              <button 
                onClick={() => { 
                  setShowAddForm(false); 
                  setEditingId(null); 
                  setPrescriptionName('');
                  setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' }); 
                }} 
                className="rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-50"
              >
                Cancel Edit
              </button>
            )}
            <button onClick={handleManualSave} disabled={isSaving} className="rounded-md bg-[#5A0A2B] px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-[#3D0324] disabled:opacity-50">
              {isSaving ? 'Saving...' : editingId ? 'Update Prescription' : 'Save Prescription'}
            </button>
          </div>
        </div>
      )}
      </div>
      )}

      <PrescriptionValuePicker
        isOpen={!!activePicker}
        onClose={() => setActivePicker(null)}
        onSelect={(val) => {
          if (activePicker) {
            setForm(prev => ({ ...prev, [activePicker.field]: val }));
          }
        }}
        title={activePicker?.title || ''}
        type={activePicker?.type || 'sph_cyl'}
      />
    </>
  );
}
