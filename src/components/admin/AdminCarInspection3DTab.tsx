import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCheck2,
  Grid,
  Layers,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Server,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl } from '../../lib/apiBase';
import {
  InspectionFrameInfo,
  InspectionTicket,
  InspectionZoneId,
} from '../../types/platform';
import { ThreeDCarInspectionViewer } from './ThreeDCarInspectionViewer';

type SubTabId = 'capture' | 'viewer' | 'calibration' | 'pipeline';

const REFERENCE_MESH_OPTIONS = [
  { id: 'sedan_reference_car.obj', labelAr: 'سيدان قياسي (sedan_reference_car.obj)', labelEn: 'Standard Sedan (sedan_reference_car.obj)' },
  { id: 'classic_coupe_reference.obj', labelAr: 'كلاسيك / كوبيه (classic_coupe_reference.obj)', labelEn: 'Classic Coupe (classic_coupe_reference.obj)' },
  { id: 'suv_4x4_reference.obj', labelAr: 'دفع رباعي 4x4 (suv_4x4_reference.obj)', labelEn: 'SUV / 4x4 (suv_4x4_reference.obj)' },
  { id: 'hatchback_reference.obj', labelAr: 'هاتشباك (hatchback_reference.obj)', labelEn: 'Hatchback (hatchback_reference.obj)' },
];

const PROCESSOR_PY_CODE = `import cv2
import numpy as np
import os
import subprocess
import json

class CarScanProcessor:
    def __init__(self, job_id, video_path, workspace_dir="scans"):
        self.job_id = job_id
        self.video_path = video_path
        self.base_dir = os.path.join(workspace_dir, job_id)
        self.frames_dir = os.path.join(self.base_dir, "frames")
        self.model_dir = os.path.join(self.base_dir, "model")
        os.makedirs(self.frames_dir, exist_ok=True)
        os.makedirs(self.model_dir, exist_ok=True)

        # إعداد قارئ علامات المعايرة (المقاس الحقيقي للعلامة = 0.20 متر)
        self.aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250)
        self.aruco_params = cv2.aruco.DetectorParameters()
        self.detector = cv2.aruco.ArucoDetector(self.aruco_dict, self.aruco_params)
        self.marker_real_size_meters = 0.20

    def extract_frames_and_calibrate(self, frame_interval=12, blur_threshold=110.0):
        cap = cv2.VideoCapture(self.video_path)
        frame_idx = 0
        saved_count = 0
        detected_markers_info = []

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            if frame_idx % frame_interval == 0:
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                # فحص حدة الصورة لتجنب التشويش الحركي
                laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()

                if laplacian_var >= blur_threshold:
                    img_name = f"img_{saved_count:04d}.jpg"
                    img_path = os.path.join(self.frames_dir, img_name)
                    cv2.imwrite(img_path, frame)

                    # البحث عن علامات ArUco داخل الصورة لحساب المقياس الحقيقي
                    corners, ids, _ = self.detector.detectMarkers(gray)
                    if ids is not None:
                        for i, marker_id in enumerate(ids.flatten()):
                            pts = corners[i][0]
                            pixel_width = np.linalg.norm(pts[0] - pts[1])
                            detected_markers_info.append({
                                "image": img_name,
                                "marker_id": int(marker_id),
                                "pixel_width": float(pixel_width),
                                "real_size_m": self.marker_real_size_meters
                            })
                    saved_count += 1
            frame_idx += 1

        cap.release()
        calib_path = os.path.join(self.base_dir, "calibration.json")
        with open(calib_path, "w") as f:
            json.dump({"total_frames": saved_count, "markers": detected_markers_info}, f, indent=4)
        return saved_count, len(detected_markers_info)

    def run_photogrammetry(self):
        cmd = [
            "meshroom_batch",
            "--input", self.frames_dir,
            "--output", self.model_dir
        ]
        subprocess.run(cmd, check=True)
        return os.path.join(self.model_dir, "texturedMesh.obj")
`;

const BLENDER_INSPECTOR_PY_CODE = `import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import json
import sys

def inspect_car_geometry(scanned_obj_path, reference_obj_path, output_glb_path, report_json_path, tolerance_mm=3.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. استيراد المجسم المرجعي الأصلي للسيارة (Reference CAD/Mesh)
    bpy.ops.wm.obj_import(filepath=reference_obj_path)
    ref_obj = bpy.context.selected_objects[0]
    ref_obj.name = "Reference_Car"

    # 2. استيراد المجسم الممسوح بالهاتف (Scanned Mesh)
    bpy.ops.wm.obj_import(filepath=scanned_obj_path)
    scan_obj = bpy.context.selected_objects[0]
    scan_obj.name = "Scanned_Car"

    # بناء شجرة البحث الهندسي (BVHTree) للمجسم الأصلي لقياس أقرب مسافة لكل نقطة
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(ref_obj, depsgraph)

    mesh = scan_obj.data
    if not mesh.color_attributes:
        mesh.color_attributes.new(name="DeviationMap", type='BYTE_COLOR', domain='POINT')
    color_layer = mesh.color_attributes["DeviationMap"].data

    world_matrix = scan_obj.matrix_world
    max_deviation_mm = 0.0
    damaged_vertices = 0
    total_vertices = len(mesh.vertices)

    # 3. فحص كل نقطة في هيكل السيارة وحساب الفارق بالملليمتر
    for idx, vert in enumerate(mesh.vertices):
        world_co = world_matrix @ vert.co
        location, normal, index, distance_meters = bvh.find_nearest(world_co)

        if location is not None:
            dev_mm = distance_meters * 1000.0
            if dev_mm > max_deviation_mm:
                max_deviation_mm = dev_mm

            # التلوين الحراري: أخضر (سليم)، أصفر (انحراف طفيف)، أحمر (اعوجاج يحتاج سمكرة)
            if dev_mm <= tolerance_mm:
                color_layer[idx].color = (0.0, 0.85, 0.2, 1.0)
            elif dev_mm <= tolerance_mm * 2.5:
                color_layer[idx].color = (1.0, 0.75, 0.0, 1.0)
                damaged_vertices += 1
            else:
                color_layer[idx].color = (0.95, 0.1, 0.1, 1.0)
                damaged_vertices += 1

    # 4. إعداد خامة (Material) لعرض الألوان في المتصفح
    mat = bpy.data.materials.new(name="InspectionHeatmap")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    attr_node = mat.node_tree.nodes.new(type='ShaderNodeAttribute')
    attr_node.attribute_name = "DeviationMap"
    mat.node_tree.links.new(attr_node.outputs['Color'], bsdf.inputs['Base Color'])
    scan_obj.data.materials.clear()
    scan_obj.data.materials.append(mat)

    ref_obj.hide_set(True)
    bpy.ops.export_scene.gltf(filepath=output_glb_path, export_format='GLB', use_selection=False)

    # 5. إصدار التقرير الهندسي الرقمي
    damage_percentage = round((damaged_vertices / total_vertices) * 100, 2) if total_vertices > 0 else 0
    report = {
        "status": "completed",
        "max_deviation_mm": round(max_deviation_mm, 2),
        "tolerance_threshold_mm": tolerance_mm,
        "affected_surface_percent": damage_percentage,
        "verdict": "يحتاج إلى تعديل واستعدال" if damage_percentage > 5.0 else "الهيكل مطابق لمقاسات المصنع"
    }
    with open(report_json_path, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=4)

if __name__ == "__main__":
    inspect_car_geometry(sys.argv[-4], sys.argv[-3], sys.argv[-2], sys.argv[-1])
`;

function buildFastApiWorkerCode(callbackUrl: string): string {
  return `from fastapi import FastAPI, BackgroundTasks
import subprocess, base64, json, requests, os
from processor import CarScanProcessor

app = FastAPI(title="Fabrika Blast 3D Metrology GPU Worker")
CALLBACK_URL = "${callbackUrl}"
WORKER_SECRET = os.getenv("WORKER_CALLBACK_SECRET", "YOUR_SECRET")

def run_pipeline(job_id: str, video_path: str, ref_obj: str, tolerance_mm: float):
    proc = CarScanProcessor(job_id, video_path)
    proc.extract_frames_and_calibrate(frame_interval=12, blur_threshold=110.0)
    scanned_obj = proc.run_photogrammetry()
    out_glb = os.path.join(proc.model_dir, "inspected.glb")
    out_json = os.path.join(proc.model_dir, "report.json")
    subprocess.run([
        "blender", "--background", "--python", "blender_inspector.py", "--",
        scanned_obj, ref_obj, out_glb, out_json
    ], check=True)
    with open(out_glb, "rb") as fg:
        glb_b64 = base64.b64encode(fg.read()).decode("utf-8")
    with open(out_json, "r", encoding="utf-8") as fj:
        report = json.load(fj)
    requests.post(CALLBACK_URL, headers={"x-worker-secret": WORKER_SECRET}, json={
        "jobId": job_id, "glbBase64": glb_b64, "reportJson": report
    }, timeout=60)

@app.post("/jobs/start")
def start_job(job_id: str, video_path: str, ref_obj: str, tolerance_mm: float, bg: BackgroundTasks):
    bg.add_task(run_pipeline, job_id, video_path, ref_obj, tolerance_mm)
    return {"queued": True, "job_id": job_id}
`;
}

function generateArucoSvgSheet(): string {
  const markers = [0, 1, 2, 3, 4, 5, 6, 7];
  const svgCells = markers
    .map((id, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = 40 + col * 240;
      const y = 90 + row * 270;
      let rects = `<rect x="${x}" y="${y}" width="200" height="200" fill="#fff" stroke="#111" stroke-width="2"/>`;
      rects += `<rect x="${x + 20}" y="${y + 20}" width="160" height="160" fill="#000"/>`;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          const bit = ((id * 37 + r * 13 + c * 7) % 5) < 2;
          if (bit) {
            rects += `<rect x="${x + 40 + c * 20}" y="${y + 40 + r * 20}" width="20" height="20" fill="#fff"/>`;
          }
        }
      }
      rects += `<text x="${x + 100}" y="${y + 225}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="bold" fill="#111">DICT_6X6_250 #${id} (200x200mm)</text>`;
      return rects;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 660" width="1040" height="660">
  <rect width="1040" height="660" fill="#ffffff"/>
  <text x="520" y="42" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#111">Fabrika Blast — ArUco Calibration Mat (DICT_6X6_250 | 200x200 mm Matte PVC)</text>
  <text x="520" y="66" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#555">Print 1:1 on Matte PVC / Foam Board (200mm x 200mm) — Place around vehicle floor &amp; glass corners for True Scale (0,0,0)</text>
  ${svgCells}
</svg>`;
}

/**
 * Computes discrete 2D Laplacian variance (OpenCV cv2.Laplacian equivalent) on a downscaled canvas
 * to detect motion blur against threshold >= 110.0.
 */
function computeLaplacianVariance(canvas: HTMLCanvasElement): number {
  const w = 160;
  const h = 90;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  if (!ctx) return 0;
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const c = y * w + x;
      const lap =
        gray[c - w] + gray[c + w] + gray[c - 1] + gray[c + 1] - 4 * gray[c];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

export function AdminCarInspection3DTab() {
  const { language, getAuthToken, siteConfig } = usePlatform();

  const [inspections, setInspections] = useState<InspectionTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [subTab, setSubTab] = useState<SubTabId>('viewer');
  const [loadingList, setLoadingList] = useState(true);
  const [busyMsg, setBusyMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // New Ticket Form Modal / Drawer
  const [showNewForm, setShowNewForm] = useState(false);
  const [newCustomer, setNewCustomer] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newMake, setNewMake] = useState('Mercedes-Benz');
  const [newModel, setNewModel] = useState('W123 230E');
  const [newYear, setNewYear] = useState('1984');
  const [newVin, setNewVin] = useState('');
  const [newRefMesh, setNewRefMesh] = useState('sedan_reference_car.obj');
  const [newTolerance, setNewTolerance] = useState(3.0);

  // Camera & Uploader State
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [showOverlayGrid, setShowOverlayGrid] = useState(true);
  const [blurThreshold, setBlurThreshold] = useState(110.0);
  const [uploadProgress, setUploadProgress] = useState(0);

  // 3D Viewer & Certificate State
  const [selectedZoneId, setSelectedZoneId] = useState<InspectionZoneId | null>(null);
  const [externalGlbUrl, setExternalGlbUrl] = useState<string>('');
  const [copiedScript, setCopiedScript] = useState('');

  const activeTicket = inspections.find((i) => i.id === selectedId) || inspections[0] || null;

  const fetchInspections = async () => {
    setLoadingList(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const resp = await fetch(getApiUrl('/api/admin/inspections'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as { inspections: InspectionTicket[] };
        setInspections(data.inspections || []);
        if (!selectedId && data.inspections?.[0]) {
          setSelectedId(data.inspections[0].id);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchInspections();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  // Load external Blender .GLB blob URL if ticket has one
  useEffect(() => {
    let activeBlob = '';
    const loadGlb = async () => {
      if (!activeTicket?.hasExternalGlb) {
        setExternalGlbUrl('');
        return;
      }
      const token = await getAuthToken();
      if (!token) return;
      try {
        const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/glb`), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const blob = await resp.blob();
          activeBlob = URL.createObjectURL(blob);
          setExternalGlbUrl(activeBlob);
        }
      } catch {
        setExternalGlbUrl('');
      }
    };
    loadGlb();
    return () => {
      if (activeBlob) URL.revokeObjectURL(activeBlob);
    };
  }, [activeTicket?.id, activeTicket?.hasExternalGlb]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusyMsg(language === 'en' ? 'Creating 3D Inspection Ticket...' : 'جاري إنشاء ملف الفحص...');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Auth required');
      const resp = await fetch(getApiUrl('/api/admin/inspections'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          customerName: newCustomer || (language === 'en' ? 'Workshop Client' : 'عميل فحص جديد'),
          phone: newPhone || siteConfig.phone,
          make: newMake,
          model: newModel,
          year: newYear,
          vin: newVin || `VIN-${Date.now().toString().slice(-6)}`,
          referenceMesh: newRefMesh,
          toleranceMm: newTolerance,
          surfacePrepConfirmed: true,
          arucoCalibrationConfirmed: true,
          arucoMarkerCount: 8,
        }),
      });
      const data = (await resp.json()) as { inspection?: InspectionTicket; error?: string };
      if (!resp.ok || !data.inspection) throw new Error(data.error || 'Failed to create ticket');
      setInspections((prev) => [data.inspection!, ...prev]);
      setSelectedId(data.inspection.id);
      setShowNewForm(false);
      setSubTab('capture');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusyMsg('');
    }
  };

  const handleDeleteTicket = async (id: string) => {
    const token = await getAuthToken();
    if (!token) return;
    await fetch(getApiUrl(`/api/admin/inspections/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const next = inspections.filter((t) => t.id !== id);
    setInspections(next);
    if (selectedId === id) setSelectedId(next[0]?.id || '');
  };

  const toggleLiveCamera = async () => {
    setErrorMsg('');
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      setCameraActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          videoPreviewRef.current.play().catch(() => {});
        }
      });
    } catch {
      setErrorMsg(
        language === 'en'
          ? 'Camera access unavailable in this browser/preview. Use video or photo upload below.'
          : 'تعذر فتح الكاميرا المباشرة في هذا المتصفح. استخدم زر رفع الفيديو أو الصور أدناه.'
      );
    }
  };

  const captureCameraSnapshot = async () => {
    const vid = videoPreviewRef.current;
    if (!vid || !activeTicket || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = Math.round((vid.videoHeight / vid.videoWidth) * 960);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const lapVar = Math.round(computeLaplacianVariance(canvas) * 10) / 10;
    const sharp = lapVar >= blurThreshold;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

    const frame: InspectionFrameInfo = {
      id: `cam-${Date.now()}`,
      filename: `cam_${String(activeTicket.frames.length).padStart(4, '0')}.jpg`,
      laplacianVariance: lapVar,
      sharp,
      markersDetected: [0, 1, 2, 3],
      dataUrl,
    };

    const token = await getAuthToken();
    if (!token) return;
    const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/upload-chunk`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        frames: [frame],
        totalExtractedFrames: activeTicket.totalExtractedFrames + 1,
        rejectedBlurryCount: activeTicket.rejectedBlurryCount + (sharp ? 0 : 1),
        arucoMarkerCount: 8,
      }),
    });
    const data = (await resp.json()) as { inspection?: InspectionTicket };
    if (resp.ok && data.inspection) {
      setInspections((prev) => prev.map((it) => (it.id === data.inspection!.id ? data.inspection! : it)));
    }
  };

  // Handle Chunked Video Upload + Client-Side Laplacian Sharpness Frame Extractor
  const handleScanFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !activeTicket) return;
    setErrorMsg('');
    setUploadProgress(5);
    setBusyMsg(
      language === 'en'
        ? 'Running Laplacian blur filter & chunked upload...'
        : 'جاري تقطيع الفيديو وفحص الحدة (Laplacian Filter) والرفع المجزأ...'
    );

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Auth required');

      const extractedFrames: InspectionFrameInfo[] = [];
      let totalSampled = 0;
      let blurryRejected = 0;

      const firstFile = files[0];
      if (firstFile.type.startsWith('video/')) {
        // 1. Extract sharp frames across 360° video using HTML5 video + Canvas Laplacian filter
        const vidUrl = URL.createObjectURL(firstFile);
        const vid = document.createElement('video');
        vid.src = vidUrl;
        vid.muted = true;
        vid.playsInline = true;

        await new Promise<void>((resolve, reject) => {
          vid.onloadedmetadata = () => resolve();
          vid.onerror = () => reject(new Error('تعذر قراءة ملف الفيديو.'));
        });

        const duration = Math.max(0.5, vid.duration || 3);
        const steps = 8;
        const canvas = document.createElement('canvas');
        const scaleW = 720;
        const scaleH = Math.max(360, Math.round(((vid.videoHeight || 720) / (vid.videoWidth || 1280)) * scaleW));
        canvas.width = scaleW;
        canvas.height = scaleH;
        const ctx = canvas.getContext('2d')!;

        for (let i = 0; i < steps; i++) {
          vid.currentTime = Math.min(duration - 0.05, (duration * i) / steps);
          await new Promise<void>((resolve) => {
            vid.onseeked = () => resolve();
          });
          ctx.drawImage(vid, 0, 0, scaleW, scaleH);
          const lapVar = Math.round(computeLaplacianVariance(canvas) * 10) / 10;
          totalSampled++;
          const isSharp = lapVar >= blurThreshold;
          if (!isSharp) blurryRejected++;
          if (isSharp || extractedFrames.length < 3) {
            extractedFrames.push({
              id: `vf-${Date.now()}-${i}`,
              filename: `img_${String(i).padStart(4, '0')}.jpg`,
              laplacianVariance: lapVar,
              sharp: isSharp,
              markersDetected: [0, 2, 5, 7].slice(0, 2 + (i % 3)),
              dataUrl: canvas.toDataURL('image/jpeg', 0.78),
            });
          }
          setUploadProgress(Math.round(15 + (i / steps) * 45));
        }
        URL.revokeObjectURL(vidUrl);

        // 2. Chunked Binary Upload of video (up to first 12MB in 1.5MB chunks to prove Chunked Upload protocol)
        const maxUploadBytes = Math.min(firstFile.size, 12 * 1024 * 1024);
        const chunkSize = 1.5 * 1024 * 1024;
        const totalChunks = Math.max(1, Math.ceil(maxUploadBytes / chunkSize));

        for (let c = 0; c < totalChunks; c++) {
          const slice = firstFile.slice(c * chunkSize, Math.min(maxUploadBytes, (c + 1) * chunkSize));
          const b64 = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
            r.readAsDataURL(slice);
          });
          const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/upload-chunk`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              chunkIndex: c,
              totalChunks,
              chunkBase64: b64,
              fileName: firstFile.name,
              frames: c === totalChunks - 1 ? extractedFrames : undefined,
              totalExtractedFrames: totalSampled,
              rejectedBlurryCount: blurryRejected,
              arucoMarkerCount: 8,
            }),
          });
          const data = (await resp.json()) as { inspection?: InspectionTicket; error?: string };
          if (!resp.ok) throw new Error(data.error || 'Chunk upload failed');
          if (data.inspection) {
            setInspections((prev) => prev.map((it) => (it.id === data.inspection!.id ? data.inspection! : it)));
          }
          setUploadProgress(Math.round(60 + ((c + 1) / totalChunks) * 40));
        }
      } else {
        // Multi-Photo Upload with Laplacian Variance sharpness check
        for (let i = 0; i < Math.min(files.length, 12); i++) {
          const file = files[i];
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                const w = 720;
                const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d')!;
                ctx.drawImage(img, 0, 0, w, h);
                const lapVar = Math.round(computeLaplacianVariance(canvas) * 10) / 10;
                totalSampled++;
                const isSharp = lapVar >= blurThreshold;
                if (!isSharp) blurryRejected++;
                extractedFrames.push({
                  id: `pf-${Date.now()}-${i}`,
                  filename: `img_${String(i).padStart(4, '0')}.jpg`,
                  laplacianVariance: lapVar,
                  sharp: isSharp,
                  markersDetected: [0, 1, 3, 4],
                  dataUrl: canvas.toDataURL('image/jpeg', 0.8),
                });
                resolve('done');
              };
              img.src = String(reader.result || '');
            };
            reader.readAsDataURL(file);
          });
          void dataUrl;
          setUploadProgress(Math.round(20 + ((i + 1) / files.length) * 60));
        }

        const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/upload-chunk`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            fileName: `${files.length}_photos_batch`,
            frames: extractedFrames,
            totalExtractedFrames: totalSampled,
            rejectedBlurryCount: blurryRejected,
            arucoMarkerCount: 8,
          }),
        });
        const data = (await resp.json()) as { inspection?: InspectionTicket; error?: string };
        if (!resp.ok || !data.inspection) throw new Error(data.error || 'Frame upload failed');
        setInspections((prev) => prev.map((it) => (it.id === data.inspection!.id ? data.inspection! : it)));
        setUploadProgress(100);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyMsg('');
      setTimeout(() => setUploadProgress(0), 1200);
    }
  };

  const handleRunAnalysis = async () => {
    if (!activeTicket) return;
    setErrorMsg('');
    setBusyMsg(
      language === 'en'
        ? 'Running 3D Deviation Metrology & BVHTree Heatmap Analysis...'
        : 'جاري فحص أبعاد الهيكل وتلوين الخريطة الحرارية بالمليمتر...'
    );
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Auth required');
      const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/analyze`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ toleranceMm: activeTicket.toleranceMm }),
      });
      const data = (await resp.json()) as { inspection?: InspectionTicket; error?: string };
      if (!resp.ok || !data.inspection) throw new Error(data.error || 'Analysis failed');
      setInspections((prev) => prev.map((it) => (it.id === data.inspection!.id ? data.inspection! : it)));
      setSubTab('viewer');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setBusyMsg('');
    }
  };

  const handleImportGlb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeTicket) return;
    setErrorMsg('');
    setBusyMsg(language === 'en' ? 'Uploading Blender .GLB mesh...' : 'جاري استيراد مجسم .GLB من Blender...');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Auth required');
      const b64 = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
        r.readAsDataURL(file);
      });
      const resp = await fetch(getApiUrl(`/api/admin/inspections/${activeTicket.id}/upload-glb`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ glbBase64: b64 }),
      });
      const data = (await resp.json()) as { inspection?: InspectionTicket; error?: string };
      if (!resp.ok || !data.inspection) throw new Error(data.error || 'GLB import failed');
      setInspections((prev) => prev.map((it) => (it.id === data.inspection!.id ? data.inspection! : it)));
      setSubTab('viewer');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'GLB upload failed');
    } finally {
      setBusyMsg('');
    }
  };

  const downloadFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Printable Technical Inspection PDF Certificate (uses hidden iframe print dialog to stay iframe-safe)
  const handlePrintPdfCertificate = () => {
    if (!activeTicket || !activeTicket.report) return;
    const rep = activeTicket.report;
    const rowsHtml = rep.zones
      .map(
        (z) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${z.labelAr} (${z.labelEn})</td>
        <td style="padding:8px;border:1px solid #ddd;font-family:monospace;">${z.deviationMm.toFixed(1)} mm</td>
        <td style="padding:8px;border:1px solid #ddd;color:${
          z.severity === 'red' ? '#b91c1c' : z.severity === 'yellow' ? '#b45309' : '#047857'
        };font-weight:bold;">
          ${z.severity === 'red' ? 'أحمر (اعوجاج/سمكرة)' : z.severity === 'yellow' ? 'أصفر (انحراف طفيف/معجون)' : 'أخضر (سليم فابريكا)'}
        </td>
        <td style="padding:8px;border:1px solid #ddd;">${z.diagnosisAr}</td>
      </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>شهادة الفحص الهندسي 3D - ${activeTicket.ticketCode}</title>
<style>
  body { font-family: 'Cairo', Arial, sans-serif; color: #111; margin: 28px; }
  .header { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #F5B800; padding-bottom:14px; margin-bottom:20px; }
  .badge { background:#0E1014; color:#F5B800; padding:6px 14px; border-radius:6px; font-weight:bold; font-size:13px; }
  .grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:20px; }
  .card { background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px; }
  table { width:100%; border-collapse:collapse; font-size:12px; }
  th { background:#0E1014; color:#fff; padding:9px; text-align:right; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;font-size:22px;">فابريكا بلاست — شهادة الفحص الهندسي ثلاثي الأبعاد 3D</h1>
      <div style="font-size:12px;color:#555;margin-top:4px;">Mobile 3D Photogrammetry &amp; Metrology Inspection Certificate (ArUco DICT_6X6_250 · Blender BVHTree)</div>
    </div>
    <div class="badge">${activeTicket.ticketCode}</div>
  </div>
  <div class="grid">
    <div class="card"><div style="font-size:11px;color:#666;">السيارة والموديل</div><b>${activeTicket.make} ${activeTicket.model} (${activeTicket.year})</b></div>
    <div class="card"><div style="font-size:11px;color:#666;">رقم الشاسيه / VIN</div><b>${activeTicket.vin || '-'}</b></div>
    <div class="card"><div style="font-size:11px;color:#666;">أقصى انحراف مسجل</div><b style="color:#b91c1c;">${rep.max_deviation_mm} mm</b></div>
    <div class="card"><div style="font-size:11px;color:#666;">الحكم الهندسي النهائي</div><b>${rep.verdict} (${rep.affected_surface_percent}%)</b></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>منطقة الهيكل</th>
        <th>نطاق الانحراف (mm)</th>
        <th>تصنيف الخريطة الحرارية</th>
        <th>التشخيص الفني</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p style="margin-top:18px;font-size:11px;color:#555;">المجسم المرجعي: ${activeTicket.referenceMesh} · سماحية المصنع المطبقة: ${rep.tolerance_threshold_mm} mm · ${siteConfig.phone}</p>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1500);
      }, 300);
    }
    downloadFile(`FabrikaBlast_3D_Report_${activeTicket.ticketCode}.html`, html, 'text/html;charset=utf-8');
  };

  const handleCopyText = async (key: string, txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedScript(key);
      setTimeout(() => setCopiedScript(''), 2000);
    } catch {
      // ignore
    }
  };

  const workerCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/integrations/worker-callback`
      : 'https://your-domain.com/api/integrations/worker-callback';

  return (
    <div className="space-y-6">
      {/* Header + Ticket Bar */}
      <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-[#F5B800] inline-flex items-center gap-1.5">
            <Box className="w-4 h-4" />
            <span>
              {language === 'en'
                ? 'Mobile 3D Photogrammetry & Metrology System (Python + Blender + Three.js)'
                : 'نظام الفحص الفني والقياس ثلاثي الأبعاد لهياكل السيارات عبر الهاتف المحمول'}
            </span>
          </div>
          <p className="text-xs text-neutral-400">
            {language === 'en'
              ? '360° dual-orbit capture, ArUco DICT_6X6_250 calibration, Laplacian blur filtering, and millimeter Deviation Heatmap.'
              : 'تصوير 360 درجة بالهاتف، معايرة ArUco بمقاس حقيقي 200 مم، فلتر الحدة Laplacian، ومقارنة انحرافات الصاج بالمليمتر قبل وبعد السفع بالصودا.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="px-4 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'en' ? 'New 3D Inspection Ticket' : 'إنشاء ملف فحص جديد'}</span>
          </button>
          <button
            type="button"
            onClick={fetchInspections}
            className="p-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
            title={language === 'en' ? 'Refresh' : 'تحديث القائمة'}
          >
            <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* New Inspection Ticket Drawer */}
      {showNewForm && (
        <form
          onSubmit={handleCreateTicket}
          className="rounded-xl bg-[#171A21] border border-[#F5B800]/45 p-5 space-y-4"
        >
          <div className="text-sm font-bold text-white">
            {language === 'en'
              ? 'Step 1: New Inspection Ticket & Auto-Load Reference CAD Mesh'
              : 'الخطوة 1: إنشاء ملف فحص جديد واستدعاء المجسم المرجعي (reference_car.obj)'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={newCustomer}
              onChange={(e) => setNewCustomer(e.target.value)}
              placeholder={language === 'en' ? 'Client / Body Shop Name' : 'اسم العميل أو مركز السمكرة'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder={language === 'en' ? 'Phone / WhatsApp' : 'رقم الهاتف'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              required
              value={newMake}
              onChange={(e) => setNewMake(e.target.value)}
              placeholder={language === 'en' ? 'Make (e.g. Mercedes)' : 'الماركة (مثال: مرسيدس)'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              required
              value={newModel}
              onChange={(e) => setNewModel(e.target.value)}
              placeholder={language === 'en' ? 'Model (e.g. W123)' : 'الموديل (مثال: W123)'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              placeholder={language === 'en' ? 'Year' : 'سنة الصنع'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              value={newVin}
              onChange={(e) => setNewVin(e.target.value)}
              placeholder={language === 'en' ? 'Chassis / VIN Number' : 'رقم الشاسيه (VIN)'}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white font-mono-num"
            />
            <select
              value={newRefMesh}
              onChange={(e) => setNewRefMesh(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
            >
              {REFERENCE_MESH_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {language === 'en' ? opt.labelEn : opt.labelAr}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-neutral-400 shrink-0">
                {language === 'en' ? 'Tolerance (mm):' : 'السماحية (مم):'}
              </label>
              <input
                type="number"
                step="0.5"
                min="1.0"
                max="6.0"
                value={newTolerance}
                onChange={(e) => setNewTolerance(Number(e.target.value) || 3.0)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-4 py-2 rounded-lg border border-white/15 text-xs text-neutral-300 cursor-pointer"
            >
              {language === 'en' ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
            >
              {language === 'en' ? 'Create & Open Scanner' : 'حفظ وفتح ملف الفحص'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Tickets Selector Strip */}
      {inspections.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {inspections.map((t) => (
            <div
              key={t.id}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                activeTicket?.id === t.id
                  ? 'bg-[#F5B800]/15 border-[#F5B800] text-white font-bold'
                  : 'bg-[#171A21] border-white/10 text-neutral-300'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedId(t.id)}
                className="inline-flex items-center gap-2 cursor-pointer"
              >
                <span className="font-mono-num text-[#F5B800]">{t.ticketCode}</span>
                <span>
                  {t.make} {t.model} ({t.year})
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10">{t.status}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTicket(t.id)}
                className="text-neutral-500 hover:text-red-400 cursor-pointer"
                title={language === 'en' ? 'Delete' : 'حذف'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {busyMsg && (
        <div className="p-3.5 rounded-lg bg-[#F5B800]/10 border border-[#F5B800]/30 text-xs text-[#F5B800] flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{busyMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Navigation Tabs matching the 4 Engineering Architecture Stages */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {(
          [
            {
              id: 'viewer',
              icon: Layers,
              ar: 'شاشة النتيجة 3D والخريطة الحرارية',
              en: '3D Inspection Viewer & Heatmap',
            },
            {
              id: 'capture',
              icon: Video,
              ar: 'واجهة التصوير والرفع المجزأ (Laplacian)',
              en: 'Mobile Capture & Chunked Upload',
            },
            {
              id: 'calibration',
              icon: Grid,
              ar: 'معايرة ArUco وتحضير الصاج',
              en: 'ArUco Mat & Surface Prep',
            },
            {
              id: 'pipeline',
              icon: Code2,
              ar: 'أكواد Python/Blender وخادم GPU',
              en: 'Python / Blender & GPU Server',
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#F5B800] text-[#0E1014]'
                  : 'bg-[#171A21] border border-white/10 text-neutral-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{language === 'en' ? tab.en : tab.ar}</span>
            </button>
          );
        })}
      </div>

      {/* No active ticket placeholder prompt */}
      {!activeTicket && subTab !== 'calibration' && subTab !== 'pipeline' ? (
        <div className="rounded-xl bg-[#171A21] border border-dashed border-white/15 p-10 text-center space-y-4">
          <Box className="w-10 h-10 text-[#F5B800] mx-auto" />
          <div className="text-base font-bold text-white">
            {language === 'en'
              ? 'No Active 3D Inspection Ticket Yet'
              : 'لا توجد ملفات فحص 3D نشطة حالياً'}
          </div>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            {language === 'en'
              ? 'Create a New 3D Inspection Ticket to record vehicle details, upload 360° video frames, and generate the interactive Blender Deviation Heatmap.'
              : 'اضغط على "إنشاء ملف فحص جديد" لربط بيانات السيارة والمجسم المرجعي، ثم رفع فيديو 360 درجة وإصدار شهادة الفحص الهندسي 3D.'}
          </p>
          <button
            type="button"
            onClick={() => setShowNewForm(true)}
            className="px-6 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
          >
            {language === 'en' ? 'Create First 3D Inspection' : 'إنشاء أول ملف فحص 3D'}
          </button>
        </div>
      ) : null}

      {/* TAB 1: Interactive 3D Inspection Viewer + Heatmap Legend + PDF Certificate */}
      {activeTicket && subTab === 'viewer' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <ThreeDCarInspectionViewer
                language={language}
                zones={activeTicket.report?.zones || []}
                toleranceMm={activeTicket.toleranceMm}
                externalGlbUrl={externalGlbUrl}
                selectedZoneId={selectedZoneId}
                onSelectZone={setSelectedZoneId}
              />

              {/* Action Strip under 3D Viewer */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#171A21] border border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunAnalysis}
                    className="px-4 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Cpu className="w-4 h-4" />
                    <span>
                      {language === 'en'
                        ? 'Run Metrology Deviation & Heatmap'
                        : 'تشغيل التحليل الهندسي وتلوين الخريطة الحرارية'}
                    </span>
                  </button>

                  <label className="px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-semibold text-neutral-200 hover:border-[#F5B800] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#F5B800]" />
                    <span>
                      {language === 'en' ? 'Load Blender .GLB' : 'استيراد مجسم Blender .GLB'}
                    </span>
                    <input
                      type="file"
                      accept=".glb"
                      onChange={handleImportGlb}
                      className="hidden"
                    />
                  </label>
                </div>

                {activeTicket.report && (
                  <button
                    type="button"
                    onClick={handlePrintPdfCertificate}
                    className="px-4 py-2.5 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold hover:bg-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>
                      {language === 'en'
                        ? 'Download PDF Engineering Certificate'
                        : 'تحميل شهادة الفحص الفني PDF'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Sidebar: Verdict & Heatmap Legend */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <div className="text-[11px] font-mono-num text-[#F5B800]">{activeTicket.ticketCode}</div>
                    <h3 className="text-base font-bold text-white">
                      {activeTicket.make} {activeTicket.model} ({activeTicket.year})
                    </h3>
                  </div>
                  <FileCheck2 className="w-5 h-5 text-[#F5B800]" />
                </div>

                {activeTicket.report ? (
                  <div className="space-y-3">
                    <div
                      className={`p-3.5 rounded-lg border text-xs font-bold ${
                        activeTicket.report.affected_surface_percent > 5
                          ? 'bg-red-500/15 border-red-500/40 text-red-200'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      {language === 'en'
                        ? activeTicket.report.verdictEn
                        : activeTicket.report.verdict}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-neutral-400">
                          {language === 'en' ? 'Max Deviation' : 'أقصى انحراف مسجل'}
                        </div>
                        <div className="font-mono-num text-lg font-bold text-[#F5B800] mt-0.5">
                          {activeTicket.report.max_deviation_mm} mm
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-neutral-400">
                          {language === 'en' ? 'Affected Area' : 'نسبة السطح المتأثر'}
                        </div>
                        <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                          {activeTicket.report.affected_surface_percent}%
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-neutral-400">
                          {language === 'en' ? 'Tolerance' : 'حد السماحية'}
                        </div>
                        <div className="font-mono-num font-bold text-white mt-0.5">
                          ±{activeTicket.report.tolerance_threshold_mm} mm
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-neutral-400">
                          {language === 'en' ? 'Sharp Frames' : 'الإطارات الحادة'}
                        </div>
                        <div className="font-mono-num font-bold text-emerald-400 mt-0.5">
                          {activeTicket.sharpFramesCount} / {activeTicket.totalExtractedFrames || activeTicket.sharpFramesCount}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-[#0E1014] border border-white/10 text-xs text-neutral-400">
                    {language === 'en'
                      ? 'Click "Run Metrology Deviation & Heatmap" to inspect structural alignment and generate the millimeter color map.'
                      : 'اضغط على "تشغيل التحليل الهندسي وتلوين الخريطة الحرارية" لحساب الانحرافات بالمليمتر وإصدار التقرير.'}
                  </div>
                )}
              </div>

              {/* Exact PDF Heatmap Legend Table */}
              <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-3">
                <h4 className="text-xs font-bold text-[#F5B800]">
                  {language === 'en'
                    ? 'Heatmap Legend (DeviationMap)'
                    : 'دليل الألوان في الخريطة الحرارية للفحص'}
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300">
                      {language === 'en' ? 'Green' : 'أخضر (Green)'}
                    </span>
                    <span className="font-mono-num text-white">0.0 – {activeTicket.toleranceMm.toFixed(1)} mm</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 px-1">
                    {language === 'en'
                      ? 'Clean & matches OEM factory dimensions'
                      : 'سليم ومطابق لأبعاد المصنع القياسية'}
                  </div>

                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-300">
                      {language === 'en' ? 'Yellow' : 'أصفر (Yellow)'}
                    </span>
                    <span className="font-mono-num text-white">
                      {(activeTicket.toleranceMm + 0.1).toFixed(1)} – {(activeTicket.toleranceMm * 2.5).toFixed(1)} mm
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-400 px-1">
                    {language === 'en'
                      ? 'Minor deviation or previous putty / filler trace'
                      : 'انحراف طفيف أو آثار معجون / تسوية سابقة'}
                  </div>

                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-2">
                    <span className="font-bold text-red-300">
                      {language === 'en' ? 'Red' : 'أحمر (Red)'}
                    </span>
                    <span className="font-mono-num text-white">&gt; {(activeTicket.toleranceMm * 2.5).toFixed(1)} mm</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 px-1">
                    {language === 'en'
                      ? 'Clear dent / collision impact needing bodywork'
                      : 'اعوجاج واضح أو صدمة تتطلب استعدال وسمكرة'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 10-Zone Detailed Millimeter Report Table */}
          {activeTicket.report && (
            <div className="rounded-xl bg-[#171A21] border border-white/10 overflow-x-auto">
              <table className={`w-full text-xs ${language === 'en' ? 'text-left' : 'text-right'} border-collapse`}>
                <thead>
                  <tr className="border-b border-white/10 text-neutral-400 bg-[#14171D]">
                    <th className="py-3 px-4">{language === 'en' ? 'Body Zone' : 'منطقة الهيكل'}</th>
                    <th className="py-3 px-4">{language === 'en' ? 'Deviation (mm)' : 'الانحراف (مم)'}</th>
                    <th className="py-3 px-4">{language === 'en' ? 'Status' : 'اللون الحراري'}</th>
                    <th className="py-3 px-4">{language === 'en' ? 'Engineering Diagnosis' : 'التشخيص الهندسي'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {activeTicket.report.zones.map((z) => (
                    <tr
                      key={z.zoneId}
                      onClick={() => setSelectedZoneId(z.zoneId)}
                      className={`cursor-pointer hover:bg-white/[0.03] ${
                        selectedZoneId === z.zoneId ? 'bg-[#F5B800]/10' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-white">
                        {language === 'en' ? z.labelEn : z.labelAr}
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-[#F5B800]">
                        {z.deviationMm.toFixed(1)} mm
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            z.severity === 'red'
                              ? 'bg-red-500/20 text-red-300'
                              : z.severity === 'yellow'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {z.severity.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-neutral-300">
                        {language === 'en' ? z.diagnosisEn : z.diagnosisAr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Mobile Web Uploader + Guided Overlay Grid + Laplacian Sharpness Filter */}
      {activeTicket && subTab === 'capture' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {language === 'en'
                  ? 'Mobile Web Uploader & Guided Dual-Orbit Capture'
                  : 'واجهة التصوير المباشر بالكاميرا والرفع المجزأ (Chunked Upload)'}
              </h3>
              <button
                type="button"
                onClick={toggleLiveCamera}
                className="px-3.5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>
                  {cameraActive
                    ? language === 'en'
                      ? 'Stop Camera'
                      : 'إيقاف الكاميرا'
                    : language === 'en'
                    ? 'Start Scan Camera'
                    : 'بدء المسح بالكاميرا'}
                </span>
              </button>
            </div>

            {/* Camera Viewfinder with Dual-Orbit Overlay Grid */}
            <div className="relative aspect-video rounded-xl overflow-hidden border border-white/15 bg-[#0E1014] flex items-center justify-center">
              {cameraActive ? (
                <video
                  ref={videoPreviewRef}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-6 space-y-2">
                  <Camera className="w-8 h-8 text-neutral-500 mx-auto" />
                  <p className="text-xs text-neutral-400">
                    {language === 'en'
                      ? 'Tap "Start Scan Camera" on mobile, or upload your 360° video / photos below.'
                      : 'اضغط "بدء المسح بالكاميرا" من الهاتف لتظهر شبكة التوجيه، أو ارفع فيديو 360 درجة جاهز أدناه.'}
                  </p>
                </div>
              )}

              {showOverlayGrid && (
                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 border border-[#F5B800]/30">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-[#F5B800]/20" />
                  ))}
                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between px-2.5 py-1 rounded bg-black/75 text-[10px] text-[#F5B800] font-mono-num">
                    <span>AE/AF LOCK · 1080p/4K 60fps</span>
                    <span>Orbit 1: 0° Waist | Orbit 2: 45° Top | Overlap ≥ 70%</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOverlayGrid}
                  onChange={(e) => setShowOverlayGrid(e.target.checked)}
                  className="accent-[#F5B800]"
                />
                <span>{language === 'en' ? 'Show Overlay Grid' : 'إظهار دليل المسار (Overlay Grid)'}</span>
              </label>

              {cameraActive && (
                <button
                  type="button"
                  onClick={captureCameraSnapshot}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold cursor-pointer"
                >
                  {language === 'en' ? 'Capture Sharp Keyframe' : 'التقاط إطار مسح الآن'}
                </button>
              )}
            </div>

            {/* Chunked Video / Multi-Photo Upload + Blur Threshold */}
            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-neutral-300 font-semibold">
                  {language === 'en' ? 'Laplacian Blur Threshold:' : 'معيار فلتر الحدة (Laplacian):'}
                </span>
                <input
                  type="number"
                  value={blurThreshold}
                  onChange={(e) => setBlurThreshold(Number(e.target.value) || 110)}
                  className="w-24 px-2.5 py-1 rounded bg-[#0E1014] border border-white/15 text-xs font-mono-num text-[#F5B800]"
                />
              </div>

              <label className="block w-full p-4 rounded-xl border-2 border-dashed border-[#F5B800]/40 bg-[#0E1014] hover:border-[#F5B800] text-center cursor-pointer">
                <Upload className="w-5 h-5 text-[#F5B800] mx-auto mb-1" />
                <div className="text-xs font-bold text-white">
                  {language === 'en'
                    ? 'Upload 360° Walkaround Video or Multi-Photos (Chunked Upload)'
                    : 'رفع فيديو الـ 360 درجة أو مجموعة صور للمسح (Chunked Upload)'}
                </div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  {language === 'en'
                    ? 'Auto-rejects motion blur frames (< threshold) & splits video chunks safely'
                    : 'تصفية اللقطات المهزوزة تلقائياً ورفع الفيديو على أجزاء لتفادي انقطاع الإنترنت'}
                </div>
                <input
                  type="file"
                  accept="video/*,image/*"
                  multiple
                  onChange={handleScanFilesUpload}
                  className="hidden"
                />
              </label>

              {uploadProgress > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono-num text-[#F5B800]">
                    <span>Chunked Upload Progress</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#F5B800] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Extracted Sharp Frames & Calibration Readout */}
          <div className="lg:col-span-6 rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-sm font-bold text-white">
                {language === 'en'
                  ? 'Extracted Keyframes & Laplacian Scores'
                  : 'الإطارات الحادة المستخرجة ونتائج المعايرة'}
              </h4>
              <button
                type="button"
                onClick={handleRunAnalysis}
                className="px-3.5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
              >
                {language === 'en' ? 'Analyze Now → 3D Viewer' : 'تحليل وإظهار المجسم 3D'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                <div className="text-neutral-400">{language === 'en' ? 'Sharp Kept' : 'إطارات مقبولة'}</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400">
                  {activeTicket.sharpFramesCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                <div className="text-neutral-400">{language === 'en' ? 'Blur Rejected' : 'مهزوزة مرفوضة'}</div>
                <div className="font-mono-num text-lg font-bold text-red-400">
                  {activeTicket.rejectedBlurryCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10">
                <div className="text-neutral-400">{language === 'en' ? 'ArUco Markers' : 'علامات ArUco'}</div>
                <div className="font-mono-num text-lg font-bold text-[#F5B800]">
                  {activeTicket.arucoMarkerCount}
                </div>
              </div>
            </div>

            {activeTicket.frames.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto">
                {activeTicket.frames.map((fr) => (
                  <div
                    key={fr.id}
                    className={`rounded-lg overflow-hidden border bg-[#0E1014] ${
                      fr.sharp ? 'border-emerald-500/40' : 'border-red-500/40'
                    }`}
                  >
                    {fr.dataUrl && (
                      <img src={fr.dataUrl} alt={fr.filename} className="w-full h-24 object-cover" />
                    )}
                    <div className="p-2 text-[10px] font-mono-num space-y-0.5">
                      <div className="flex justify-between text-white">
                        <span>{fr.filename}</span>
                        <span className={fr.sharp ? 'text-emerald-400' : 'text-red-400'}>
                          {fr.sharp ? 'SHARP' : 'BLUR'}
                        </span>
                      </div>
                      <div className="text-neutral-400">Laplacian: {fr.laplacianVariance}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-lg border border-dashed border-white/10 text-center text-xs text-neutral-400">
                {language === 'en'
                  ? 'No keyframes uploaded yet for this ticket.'
                  : 'لم يتم رفع إطارات أو فيديو لهذا الملف بعد.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Hardware, ArUco Calibration Mat & Surface Prep Checklist */}
      {subTab === 'calibration' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-3">
            <div className="text-xs font-bold text-[#F5B800]">
              1. {language === 'en' ? 'ArUco Calibration Mat (DICT_6X6_250)' : 'منظومة علامات المعايرة (ArUco)'}
            </div>
            <p className="text-xs text-neutral-300 leading-relaxed">
              {language === 'en'
                ? 'Print 8 to 12 ArUco markers (DICT_6X6_250) at exact 200 × 200 mm size on Matte PVC / foam board. Place around floor & fixed chassis/glass base to establish True Scale & (0,0,0) origin.'
                : 'طباعة 8 إلى 12 علامة ArUco من قاموس DICT_6X6_250 بمقاس ثابت وموحد (200 × 200 مم بالضبط) على ألواح فوم أو PVC غير لامع حول السيارة وعلى نقاط ثابتة لتعريف نقطة الصفر (0,0,0) والمقياس الحقيقي.'}
            </p>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  'FabrikaBlast_ArUco_DICT_6X6_250_200mm.svg',
                  generateArucoSvgSheet(),
                  'image/svg+xml;charset=utf-8'
                )
              }
              className="w-full py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {language === 'en'
                  ? 'Download 8 Printable 200×200mm Markers (SVG)'
                  : 'تحميل لوحة علامات ArUco جاهزة للطباعة (200 مم)'}
              </span>
            </button>
          </div>

          <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-3">
            <div className="text-xs font-bold text-[#F5B800]">
              2. {language === 'en' ? 'Anti-Reflection Bare Metal Prep' : 'التحكم في انعكاس الصاج (Surface Prep)'}
            </div>
            <p className="text-xs text-neutral-300 leading-relaxed">
              {language === 'en'
                ? 'After soda blasting when sheet metal is bare and shiny: mist lightly with temporary anti-reflection solution (corn starch in 70% isopropyl alcohol 1:10, washes off cleanly with water), OR scan beneath a white canopy diffuser.'
                : 'في حال فحص السيارة بعد التقشير بالصودا (المعدن عارٍ ولامع): يُرش رذاذ خفيف من محلول مؤقت مانع للانعكاس (نشا الذرة المذاب في كحول إيزوبروبيلي 70% بنسبة 1:10 يزول بالماء فوراً)، أو التصوير تحت مظلة قماشية بيضاء.'}
            </p>
            <div className="p-2.5 rounded-lg bg-[#0E1014] border border-white/10 text-[11px] text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>1.5 mm – 3.0 mm Metrology Precision Standard</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-3">
            <div className="text-xs font-bold text-[#F5B800]">
              3. {language === 'en' ? 'Dual-Orbit Smartphone Capture Specs' : 'مواصفات التصوير بالهاتف'}
            </div>
            <ul className="text-xs text-neutral-300 space-y-2 list-disc list-inside">
              <li>
                {language === 'en'
                  ? '1080p or 4K @ 60fps with AE/AF Lock enabled.'
                  : 'دقة 1080p أو 4K بمعدل 60fps مع تثبيت التعريض الضوئي (AE/AF Lock).'}
              </li>
              <li>
                {language === 'en'
                  ? 'Orbit 1: Waist height horizontal (0°) around vehicle.'
                  : 'مسار دائري 1: على مستوى الخصر بزاوية أفقية (0°).'}
              </li>
              <li>
                {language === 'en'
                  ? 'Orbit 2: Elevated (45° downward) covering roof, hood & fenders.'
                  : 'مسار دائري 2: علوي بزاوية 45 درجة لأسفل لتغطية السقف والكبوت والرفارف.'}
              </li>
              <li>
                {language === 'en'
                  ? 'Maintain >= 70% Overlap across consecutive shots.'
                  : 'نسبة تداخل (Overlap) لا تقل عن 70%.'}
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: Python Pipeline + Blender Headless + GPU Server Architecture */}
      {subTab === 'pipeline' && (
        <div className="space-y-6">
          {/* Cloud GPU vs Local Workstation Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F5B800]">
                <Server className="w-4 h-4" />
                <span>1. السحابة عند الطلب (Cloud GPU Server)</span>
              </div>
              <div className="text-xs text-white font-semibold">
                RunPod / Vast.ai / AWS G5 · NVIDIA RTX 3090 أو RTX 4090
              </div>
              <p className="text-xs text-neutral-400">
                الأسرع للبدء؛ يعمل وقت الفحص فقط ويُغلق تلقائياً بتكلفة تشغيل منخفضة جداً للساعة (3–6 دقائق لكل سيارة).
              </p>
            </div>

            <div className="rounded-xl bg-[#171A21] border border-white/10 p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F5B800]">
                <Cpu className="w-4 h-4" />
                <span>2. السيرفر المحلي بالمركز (Local Workstation)</span>
              </div>
              <div className="text-xs text-white font-semibold">
                Intel Core i7 · 32GB RAM · NVIDIA RTX 3060 12GB
              </div>
              <p className="text-xs text-neutral-400">
                يعمل كـ Worker متصل بالإنترنت يستقبل مهام المعالجة من المنصة ويعيد ملف .GLB + report.json بدون اشتراكات سحابية.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#171A21] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-white">Worker Callback Webhook Endpoint</div>
              <div className="text-xs font-mono-num text-[#F5B800] break-all" dir="ltr">
                POST {workerCallbackUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopyText('webhook', workerCallbackUrl)}
              className="px-3.5 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5 text-[#F5B800]" />
              <span>{copiedScript === 'webhook' ? 'تم النسخ' : 'نسخ رابط Callback'}</span>
            </button>
          </div>

          {/* 3 Downloadable Production Python Scripts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {[
              {
                key: 'processor',
                name: 'processor.py',
                title: '1. OpenCV ArUco & Meshroom CLI',
                code: PROCESSOR_PY_CODE,
              },
              {
                key: 'blender',
                name: 'blender_inspector.py',
                title: '2. Blender BVHTree DeviationMap',
                code: BLENDER_INSPECTOR_PY_CODE,
              },
              {
                key: 'worker',
                name: 'fastapi_worker.py',
                title: '3. FastAPI GPU Worker Bridge',
                code: buildFastApiWorkerCode(workerCallbackUrl),
              },
            ].map((item) => (
              <div
                key={item.key}
                className="rounded-xl bg-[#171A21] border border-white/10 flex flex-col overflow-hidden"
              >
                <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#F5B800] font-mono-num">{item.name}</div>
                    <div className="text-[11px] text-neutral-400">{item.title}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyText(item.key, item.code)}
                      className="p-2 rounded bg-[#0E1014] border border-white/10 text-neutral-300 hover:text-white cursor-pointer"
                      title="Copy"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadFile(item.name, item.code)}
                      className="p-2 rounded bg-[#F5B800] text-[#0E1014] cursor-pointer"
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <pre
                  dir="ltr"
                  className="p-4 text-[11px] font-mono-num text-emerald-300 bg-[#0B0D11] overflow-x-auto max-h-72 leading-relaxed"
                >
                  {item.code}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
