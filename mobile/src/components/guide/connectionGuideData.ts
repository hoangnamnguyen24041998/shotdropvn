import * as FileSystem from 'expo-file-system/legacy';
import type { WifiFtpStatus } from '../../types';

export type ConnectionMode = 'otg' | 'wifi';
export type CanonModelOption = 'r5_r6_5d4' | 'dslr_no_ftp' | 'r8_r10_r50';

export const CAMERA_MODEL_PREF_FILE = 'shotdrop_camera_model_pref.json';

export async function loadSavedCameraModel(): Promise<CanonModelOption | null> {
  const prefPath = `${FileSystem.documentDirectory ?? ''}${CAMERA_MODEL_PREF_FILE}`;
  if (!prefPath) return null;
  try {
    const info = await FileSystem.getInfoAsync(prefPath);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(prefPath);
    const parsed = JSON.parse(raw) as { model?: CanonModelOption } | null;
    if (parsed?.model && CAMERA_MODELS.some((m) => m.id === parsed.model)) {
      return parsed.model;
    }
  } catch {
    // Ignore corrupt stored preference
  }
  return null;
}

export function saveCameraModel(modelId: CanonModelOption): void {
  const prefPath = `${FileSystem.documentDirectory ?? ''}${CAMERA_MODEL_PREF_FILE}`;
  if (prefPath) {
    void FileSystem.writeAsStringAsync(
      prefPath,
      JSON.stringify({ model: modelId })
    ).catch(() => {});
  }
}

export interface GuideStep {
  title: string;
  desc: string;
}

export interface GuideBanner {
  tone: 'ok' | 'warn';
  title: string;
  desc: string;
  switchToOtgLabel?: string;
}

export interface CameraModelConfig {
  id: CanonModelOption;
  label: string;
  tag: string;
  supportsDirectFtp: boolean;
}

export const CAMERA_MODELS: CameraModelConfig[] = [
  {
    id: 'dslr_no_ftp',
    label: 'DSLR / 70D–90D / RP',
    tag: 'Không FTP',
    supportsDirectFtp: false,
  },
  {
    id: 'r5_r6_5d4',
    label: 'R6 / R5 / 5D4',
    tag: 'Có FTP',
    supportsDirectFtp: true,
  },
  {
    id: 'r8_r10_r50',
    label: 'R8 / R7 / R10 / R50',
    tag: 'Cáp / MFT',
    supportsDirectFtp: false,
  },
];

export function getGuideContent(
  model: CanonModelOption,
  mode: ConnectionMode,
  wifiFtpStatus: WifiFtpStatus
): { banner: GuideBanner; steps: GuideStep[] } {
  const ipLabel = wifiFtpStatus.primaryIp ?? 'hiển thị trên app';

  if (mode === 'wifi') {
    if (model === 'dslr_no_ftp') {
      return {
        banner: {
          tone: 'warn',
          title: 'Dòng DSLR / RP không hỗ trợ FTP trực tiếp',
          desc: 'Khuyên dùng cáp USB OTG hoặc chuyển ảnh qua Camera Connect.',
          switchToOtgLabel: 'Xem hướng dẫn USB OTG',
        },
        steps: [
          {
            title: 'Cách 1: Cắm cáp USB OTG (tự động 100%)',
            desc: 'Tắt Wi-Fi trên máy → cắm cáp dữ liệu qua OTG để tự đẩy ảnh ngay khi chụp.',
          },
          {
            title: 'Cách 2: Canon Camera Connect → Thư viện',
            desc: 'Chép ảnh về máy qua Camera Connect rồi chọn ảnh trong ShotDrop VN.',
          },
        ],
      };
    }

    if (model === 'r8_r10_r50') {
      return {
        banner: {
          tone: 'warn',
          title: 'R8 / R7 / R10 / R50 cần cáp OTG hoặc Canon MFT',
          desc: 'Thân máy không có menu FTP sẵn; cắm cáp USB-C OTG nhanh và ổn định nhất.',
          switchToOtgLabel: 'Xem hướng dẫn USB-C OTG',
        },
        steps: [
          {
            title: 'Cắm cáp USB-C ↔ USB-C OTG',
            desc: 'Chạy thẳng qua USB PTP, ổn định khi chụp sự kiện đông người.',
          },
          {
            title: 'Hoặc dùng app Canon Mobile File Transfer',
            desc: `Bật Hotspot + Wi-Fi FTP (Port ${wifiFtpStatus.port}) → trỏ FTP tới IP ${ipLabel}, User ${wifiFtpStatus.username}, Pass ${wifiFtpStatus.password}.`,
          },
        ],
      };
    }

    return {
      banner: {
        tone: 'ok',
        title: 'Hỗ trợ Wi-Fi FTP Transfer trực tiếp',
        desc: 'R6 / R5 / R3 / 5D Mark IV tự đẩy JPEG ngay sau mỗi tấm chụp.',
      },
      steps: [
        {
          title: 'Bật Hotspot điện thoại (khuyên dùng)',
          desc: 'Giữ 4G/5G đẩy lên QR trong khi máy ảnh nối Wi-Fi nội bộ.',
        },
        {
          title: 'Bật tab Wi-Fi trên ShotDrop VN',
          desc: `Gạt bật kết nối để mở cổng FTP ${wifiFtpStatus.port}.`,
        },
        {
          title: 'Cài đặt FTP trên máy ảnh Canon',
          desc: `MENU → Wi-Fi → FTP Transfer: IP ${ipLabel} • Port ${wifiFtpStatus.port} • Passive: Enable • ${wifiFtpStatus.username}/${wifiFtpStatus.password}.`,
        },
        {
          title: 'Bật Auto Transfer & chụp',
          desc: 'Ảnh JPEG mới tự động đẩy thẳng lên mã QR.',
        },
      ],
    };
  }

  // OTG mode instructions tailored to selected camera lineup
  if (model === 'dslr_no_ftp') {
    return {
      banner: {
        tone: 'ok',
        title: 'DSLR ổn định qua Cáp USB OTG',
        desc: 'Tắt Wi-Fi trên máy ảnh trước khi cắm cáp.',
      },
      steps: [
        {
          title: 'Tắt Wi-Fi trên máy ảnh (MENU → Wi-Fi → Disable)',
          desc: 'Canon khoá cổng USB nếu Wi-Fi đang bật.',
        },
        {
          title: 'Cắm cáp dữ liệu Mini-USB + đầu chuyển OTG',
          desc: 'Dùng cáp truyền data (không dùng cáp chỉ sạc).',
        },
        {
          title: 'Cấp quyền USB hoặc chọn thư mục DCIM',
          desc: 'Bấm OK khi máy hỏi quyền USB, hoặc dùng đầu đọc thẻ → Chọn thư mục OTG.',
        },
        {
          title: 'Bật AUTO ON & chụp JPEG / RAW+JPEG',
          desc: 'Ảnh chụp mới tự đẩy lên QR.',
        },
      ],
    };
  }

  if (model === 'r8_r10_r50') {
    return {
      banner: {
        tone: 'ok',
        title: 'Cắm trực tiếp cáp USB-C ↔ USB-C OTG',
        desc: 'Tốc độ cao và ổn định nhất cho R8 / R7 / R10 / R50.',
      },
      steps: [
        {
          title: 'Tắt Wi-Fi / Bluetooth trên máy ảnh',
          desc: 'Tránh xung đột khoá cổng USB.',
        },
        {
          title: 'Cắm cáp USB-C truyền dữ liệu',
          desc: 'Tránh cáp chỉ sạc; không chọn USB Power Only.',
        },
        {
          title: 'Cấp quyền USB hoặc chọn DCIM',
          desc: 'Bấm OK trên hộp thoại USB để tự đồng bộ JPEG.',
        },
      ],
    };
  }

  return {
    banner: {
      tone: 'ok',
      title: 'R6 / R5 / 5D4 hỗ trợ cả OTG dây & Wi-Fi FTP',
      desc: 'Dùng cáp OTG khi nơi chụp nhiễu sóng Wi-Fi.',
    },
    steps: [
      {
        title: 'Tắt Wi-Fi / FTP trên thân máy',
        desc: 'Đảm bảo cổng USB không bị khoá.',
      },
      {
        title: 'Cắm cáp dữ liệu USB-C / Mini-USB + OTG',
        desc: 'Hoặc cắm đầu đọc thẻ qua Hub.',
      },
      {
        title: 'Cấp quyền USB / Chọn thư mục DCIM',
        desc: 'Bấm OK quyền USB hoặc trỏ DCIM với đầu đọc thẻ.',
      },
      {
        title: 'Bật AUTO ON & bấm chụp',
        desc: 'JPEG mới chụp tự nối tiếp lên mã QR.',
      },
    ],
  };
}
