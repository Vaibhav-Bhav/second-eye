import { useState, useEffect } from 'react';
import { UploadCloud, FileText, Image as ImageIcon, Plus, Edit3, Trash2, ArrowLeft } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { toast } from 'sonner';
import { PrescriptionOcrUploader } from '../ai/PrescriptionOcrUploader';
import { PrescriptionValuePicker } from '../ui/PrescriptionValuePicker';

export function PrescriptionTab() {
  const [activeTab, setActiveTab] = useState<'upload' | 'manual'>('upload');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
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
      const data = await apiClient.get<any[]>('/prescriptions');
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
      const finalName = prescriptionName?.trim() || `Prescription - ${new Date().toLocaleDateString()}`;
      if (editingId) {
        const payload: any = { name: finalName, details: form };
        await apiClient.put(`/profile/prescription/${editingId}`, payload);
        toast.success('Prescription updated successfully!');
      } else {
        await apiClient.post('/prescriptions', { type: 'manual', details: form, name: finalName });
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

  // Delete handles from deleteConfirmId modal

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

      let token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      if (!token) {
        const { supabase } = await import('../../lib/supabase');
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token || null;
      }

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
      {/* Top Row: Title + Compact Button */}
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <h2 className="font-serif text-lg md:text-xl font-bold text-[#3B0B24]">
          My Prescriptions
        </h2>
        {!showAddForm && (
          <button
            onClick={() => {
              setEditingId(null);
              setPrescriptionName('');
              setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
              setActiveTab('upload');
              setShowAddForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#3B0B24] text-white hover:bg-[#2D061A] transition-colors shrink-0 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5"/>
            <span>Add New</span>
          </button>
        )}
      </div>

      {/* Full Width Subtitle */}
      <p className="text-xs text-neutral-500 mb-5 leading-relaxed">
        Save your eye prescriptions for a faster checkout experience.
      </p>

      {prescriptions.length > 0 && !showAddForm && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          {prescriptions.map((p) => (
            <div
              key={p.id}
              className="p-4 rounded-xl border border-neutral-200/80 bg-white shadow-xs hover:border-[#5A0A2B] hover:shadow-sm transition-all cursor-pointer flex items-start justify-between gap-3"
              onClick={() => {
                setEditingId(p.id);
                setForm(p.details || { odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
                setPrescriptionName(p.name || '');
                if (p.details || p.type === 'manual') {
                  setActiveTab('manual');
                } else {
                  setActiveTab('upload');
                }
                setShowAddForm(true);
              }}
            >
              {/* Left side: Icon, Name, Date, details */}
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="h-12 w-12 bg-neutral-100 rounded-lg flex items-center justify-center shrink-0 border border-neutral-200/60 overflow-hidden text-[#5A0A2B]">
                  {p.type === 'upload' ? (
                    (p.imageUrl || '').toLowerCase().endsWith('.pdf') ? (
                      <div className="flex items-center justify-center w-full h-full bg-red-50 text-red-500">
                        <FileText className="h-5 w-5" />
                      </div>
                    ) : p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt="Prescription"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          if (e.currentTarget.parentElement) {
                            e.currentTarget.parentElement.classList.add('flex', 'items-center', 'justify-center', 'bg-neutral-100');
                          }
                        }}
                      />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-neutral-400" />
                    )
                  ) : (
                    <FileText className="h-5 w-5 text-[#5A0A2B]" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-neutral-900 text-sm truncate">
                    {p.name || 'Unnamed Prescription'}
                  </h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    Added on {new Date(p.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </p>
                  <p className="text-[11px] text-neutral-500 font-medium uppercase tracking-wider mt-1">
                    {p.type === 'upload' ? ((p.imageUrl || '').toLowerCase().endsWith('.pdf') ? 'Uploaded PDF' : 'Uploaded Image') : 'Manual Entry'}
                  </p>
                  {p.details && (
                    <p className="text-xs text-neutral-700 mt-1.5 font-medium">
                      OD: {p.details.odSph || '0'} | OS: {p.details.osSph || '0'}
                    </p>
                  )}
                </div>
              </div>

              {/* Right side: edit and delete icons aligned to top-right */}
              <div className="flex items-center gap-1 shrink-0 -mr-1 -mt-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingId(p.id);
                    setForm(p.details || { odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
                    setPrescriptionName(p.name || '');
                    if (p.details || p.type === 'manual') {
                      setActiveTab('manual');
                    } else {
                      setActiveTab('upload');
                    }
                    setShowAddForm(true);
                  }}
                  className="text-neutral-400 hover:text-[#5A0A2B] transition-colors p-1.5 rounded-md hover:bg-neutral-50"
                  title="Edit Prescription"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteConfirmId(p.id);
                  }}
                  className="text-neutral-400 hover:text-red-500 transition-colors p-1.5 rounded-md hover:bg-neutral-50"
                  title="Delete Prescription"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddForm && (
        <div>
          <div className="mb-6">
            <button
              onClick={() => {
                setShowAddForm(false);
                setEditingId(null);
                setPrescriptionName('');
                setForm({ odSph: '', odCyl: '', odAxis: '', odAdd: '', osSph: '', osCyl: '', osAxis: '', osAdd: '', pd: '' });
              }}
              className="flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to list</span>
            </button>
          </div>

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

            {/* If editing an uploaded file, show its image */}
            {editingId && (() => {
              const p = prescriptions.find(x => x.id === editingId);
              if (p?.type === 'upload' && p.imageUrl) {
                return (
                  <div className="mb-8 space-y-4">
                    <h2 className="text-lg font-bold text-gray-900">Document Preview</h2>
                    <div className="bg-gray-50 rounded-lg p-2 border border-gray-200">
                      {(p.imageUrl || '').toLowerCase().endsWith('.pdf') ? (
                        <iframe src={p.imageUrl} className="w-full h-96 rounded-lg border border-gray-200" title="Prescription PDF" />
                      ) : (
                        <img
                          src={p.imageUrl}
                          alt="Prescription"
                          crossOrigin="anonymous"
                          className="max-h-96 object-contain mx-auto rounded-lg"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            if (e.currentTarget.parentElement) {
                              const pNode = document.createElement('p');
                              pNode.className = 'text-gray-500 text-sm text-center py-10';
                              pNode.innerText = 'Document preview is currently unavailable.';
                              e.currentTarget.parentElement.appendChild(pNode);
                            }
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              }
              return null;
            })()}

            {!editingId && activeTab === 'upload' && (
              <div className="space-y-6">
                <h2 className="text-lg font-bold text-gray-900">Upload Prescription Image</h2>
                <p className="text-sm text-gray-500">Upload a clear photo of your doctor's slip. Our AI will extract the values automatically.</p>

                <PrescriptionOcrUploader
                  onVerified={async (extractedData, uploadedFile) => {
                    setIsSaving(true);
                    try {
                      const { supabase } = await import('../../lib/supabase');
                      const fileExt = uploadedFile.name.split('.').pop();
                      const fileName = `${Math.random().toString(36).substring(7)}_${Date.now()}.${fileExt}`;
                      const filePath = `user_uploads/${fileName}`;

                      const { error: uploadError } = await supabase.storage
                        .from('prescriptions')
                        .upload(filePath, uploadedFile);

                      if (uploadError) throw uploadError;

                      const { data: { publicUrl } } = supabase.storage
                        .from('prescriptions')
                        .getPublicUrl(filePath);

                      const finalName = prescriptionName?.trim() || `Prescription - ${new Date().toLocaleDateString()}`;

                      await apiClient.post('/prescriptions', {
                        name: finalName,
                        type: 'upload',
                        imageUrl: publicUrl,
                        details: {
                          odSph: extractedData.odSph?.toString() || '',
                          odCyl: extractedData.odCyl?.toString() || '',
                          odAxis: extractedData.odAxis?.toString() || '',
                          odAdd: extractedData.odAdd?.toString() || '',
                          osSph: extractedData.osSph?.toString() || '',
                          osCyl: extractedData.osCyl?.toString() || '',
                          osAxis: extractedData.osAxis?.toString() || '',
                          osAdd: extractedData.osAdd?.toString() || '',
                          pd: extractedData.pd?.toString() || '',
                        }
                      });

                      toast.success('Prescription uploaded and saved successfully!');
                      fetchPrescription();
                      setShowAddForm(false);
                    } catch (err: any) {
                      console.error(err);
                      toast.error(err.message || 'Failed to process prescription upload');
                    } finally {
                      setIsSaving(false);
                    }
                  }}
                />
              </div>
            )}

            {(editingId || (!editingId && activeTab === 'manual')) && (
              <div className="space-y-6">
                <h2 className="text-lg font-bold text-gray-900 mb-4">{editingId ? 'Prescription Values' : 'Manual Entry'}</h2>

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

          {deleteConfirmId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-lg p-6 w-full max-w-sm shadow-xl">
                <h3 className="text-lg font-bold text-gray-900 mb-2">Delete Prescription</h3>
                <p className="text-sm text-gray-500 mb-6">Are you sure you want to delete this prescription?</p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setDeleteConfirmId(null)}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      if (!deleteConfirmId) return;
                      try {
                        await apiClient.delete(`/prescriptions/${deleteConfirmId}`);
                        toast.success('Prescription deleted successfully');
                        setDeleteConfirmId(null);
                        fetchPrescription();
                      } catch (err: any) {
                        toast.error(err.message || 'Failed to delete prescription');
                      }
                    }}
                    className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      );
}
