/**
 * BikeHelper 3D 材质与光照建议书 — v1.0
 * ---------------------------------------------------------------------------
 * 面向 Stage 2A「编程」：把 B+ 参数化模型从"廉价玩具感"拉回"精密机械感"的
 * 具体 PBR 参数与布光配方。所有数值均为视觉外观参数（设计职责范围），
 * 不含任何扭矩 / 磨耗 / 安全数据 —— 那些以 Stage 2C 知识包为准。
 *
 * 合入方式：`src/three/materials.ts`，由 ProceduralBikeAdapter 在生成部件时
 * 按 `PART_MATERIAL_MAP[partId]` 取材质。
 *
 * ---------------------------------------------------------------------------
 * ⚠️ 模型配色禁区（本系统最重要的一条 3D 约束）
 * ---------------------------------------------------------------------------
 * 3D 模型本身**禁止使用高饱和青色与高饱和橙色**。这两支色相在 UI 里已被
 * 语义独占：青 = 交互/选中，橙 = 当前作业目标。若车架或零件本身就带橙/青，
 * "当前步骤高亮哪个零件"这一最关键的视觉信号会瞬间失效（用户会分不清是
 * 零件本色还是高亮）。同理，禁止用红色做零件本色 —— 红只属于安全红线。
 *
 * 模型允许的色域：石墨灰 / 钛灰 / 原色铝 / 不锈钢 / 镀铬 / 哑光碳黑橡胶，
 * 即"金属与橡胶的真实本色"。品牌感靠**材质质感与光影层次**建立，不靠彩漆。
 */

/* ==========================================================================
   1. 渲染器与全局基调
   ========================================================================== */
export const RENDERER_CONFIG = {
  /** R3F <Canvas> 的 gl 属性 */
  gl: {
    antialias: true,
    powerPreference: 'high-performance' as const,
    /** ACES 会压暗高光并轻微去饱和，最适合金属质感；不要用 Reinhard（发灰） */
    toneMappingExposure: 1.05,
  },
  /** 像素比上限 2：3x 屏再往上收益极低，填充率开销翻倍 */
  dpr: [1, 2] as [number, number],
  shadows: true,
  /** 阴影只允许主光投射，见 LIGHTING_RIG.key */
  shadowMapType: 'PCFSoftShadowMap' as const,
  outputColorSpace: 'sRGB' as const,
} as const

/* ==========================================================================
   2. 材质配方（MeshPhysicalMaterial 参数）
   --------------------------------------------------------------------------
   约定：`envMapIntensity` 统一走全局 ENV_INTENSITY，不要逐材质乱调；
   金属质感 90% 来自环境反射，材质本身只负责粗糙度与各向异性。
   ========================================================================== */
export const ENV_INTENSITY = 1.15

export type MaterialRecipe = {
  /** 传进 <meshPhysicalMaterial> 的属性 */
  params: Record<string, number | string | boolean>
  /** 给「编程」的补充说明 */
  note?: string
}

export const MATERIALS = {
  /* --- 车架：缎面钛灰烤漆 ------------------------------------------------
     为什么不选纯黑车架：画布底色是 #0b0e13，纯黑车架会"沉进背景"，
     轮廓全靠边缘光撑着，新手很难看清车架几何。钛灰在深色背景上自带
     明度差，同时不与任何 UI 语义色冲突。 */
  frameSatinTitanium: {
    params: {
      color: '#46505e',
      metalness: 0.55,
      roughness: 0.42,
      clearcoat: 0.4,
      clearcoatRoughness: 0.38,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '若需要"更贵"的阳极氧化观感，可把 metalness 提到 0.8、roughness 降到 0.34，但会更容易暴露参数化几何的折面。',
  },

  /* --- 阳极氧化铝（把立 / 座管 / 曲柄 / 卡钳壳体 / 花鼓壳） --------------- */
  anodizedAluminumGraphite: {
    params: {
      color: '#2c333d',
      metalness: 0.92,
      roughness: 0.38,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '深色阳极氧化：金属度接近 1 但粗糙度偏高，呈现"哑光金属"而非镜面。',
  },
  anodizedAluminumRaw: {
    params: {
      color: '#aab2bd',
      metalness: 0.95,
      roughness: 0.32,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '原色铝（银色）：用于碟片螺栓、卡钳安装座等小五金，帮助用户在 L2 视图里分辨紧固件。',
  },
  /* --- 缎面阳极氧化铝（曲柄臂等大面积运动件） ---------------------------
     曲柄臂是 L2 工作台里最大的可动面，金属度接近 1 时只剩环境反射，
     背光机位下会塌成一块黑板，踩踏旋转演示就看不出曲柄在转。 */
  anodizedAluminumSatin: {
    params: {
      color: '#aab2bd',
      metalness: 0.62,
      roughness: 0.44,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '实际颜色由顶点色决定；金属度取 0.62 保留漫反射，任何机位都能读出体积。',
  },

  /* --- 气室体积（前叉空气弹簧正 / 负气室） --------------------------------
     气室不是实体零件，而是"空气占位"：用半透明中性体积标出活塞两侧的容积，
     压缩行程里靠缩放体积来表达正负气室此消彼长。色相保持中性，避免与 UI 语义色冲突。 */
  airChamberVolume: {
    params: {
      color: '#dfe7f0',
      metalness: 0.0,
      roughness: 0.22,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      envMapIntensity: ENV_INTENSITY * 0.6,
    },
    note: '实际颜色由顶点色决定；两个气室用不同明度的中性灰区分，不使用青 / 橙 / 红。',
  },

  /* --- 拉丝不锈钢（碟片） -------------------------------------------------
     anisotropy 是碟片"拉丝"质感的唯一来源；缺了它碟片会像一块塑料圆盘。
     anisotropyRotation 沿圆周方向（切向），才能拉出同心圆拉丝纹。 */
  brushedStainlessRotor: {
    params: {
      color: '#c4cad3',
      metalness: 1.0,
      roughness: 0.3,
      anisotropy: 0.75,
      /** 径向拉丝：需按碟片 UV 的切向设置；若用极坐标 UV 则取 0 */
      anisotropyRotation: 0,
      envMapIntensity: ENV_INTENSITY * 1.1,
    },
    note: '碟片是 L2 视图的视觉主角，roughness 不要低于 0.25，否则会映出整个环境变成"镜子"，反而看不清打孔。',
  },

  /* --- 镀铬避震内管（前叉内管 / 后胆活塞杆） ------------------------------ */
  chromeStanchion: {
    params: {
      color: '#e6eaef',
      metalness: 1.0,
      roughness: 0.07,
      envMapIntensity: ENV_INTENSITY * 1.25,
    },
    note: '低粗糙度镀铬极度依赖环境贴图质量：必须使用 LIGHTING_RIG 里的 Lightformer 阵列，否则会反射出一片死黑。',
  },

  /* --- 哑光碳黑橡胶（外胎 / 把套 / 脚踏 / 油管外皮） ---------------------- */
  matteCarbonRubber: {
    params: {
      color: '#14171c',
      metalness: 0.0,
      roughness: 0.88,
      envMapIntensity: ENV_INTENSITY * 0.55,
    },
    note: '橡胶必须把 envMapIntensity 压低，否则会在暗背景上泛出一圈塑料光泽。',
  },

  /* --- 哑光工程塑料（来令片背板 / 刹把护套 / 导轮） ----------------------- */
  engineeringPolymer: {
    params: {
      color: '#1e232b',
      metalness: 0.0,
      roughness: 0.55,
      clearcoat: 0.15,
      clearcoatRoughness: 0.6,
      envMapIntensity: ENV_INTENSITY * 0.8,
    },
  },

  /* --- 来令片摩擦层（烧结金属 / 树脂混合） ------------------------------- */
  brakePadFriction: {
    params: {
      color: '#3a3f47',
      metalness: 0.35,
      roughness: 0.78,
      envMapIntensity: ENV_INTENSITY * 0.7,
    },
    note: '摩擦层需与背板（engineeringPolymer）形成明显明度差，用户才能一眼看出"哪一层是 ≤0.5 mm 磨耗红线要看的那层"。',
  },

  /* --- 链条 / 飞轮（发黑处理钢） ------------------------------------------ */
  blackOxideSteel: {
    params: {
      color: '#3b424d',
      metalness: 0.9,
      roughness: 0.45,
      envMapIntensity: ENV_INTENSITY,
    },
  },

  /* --- 后拨 / 指拨机身：哑光阳极铝（低金属度保漫反射） --------------------
     后拨是本车最复杂的小机械，必须靠漫反射撑出体积感。金属度接近 1 时机身
     只剩环境反射，在深色画布上会塌成一块黑砖，平行四边形连杆、H/L 限位
     螺丝与稳链器拨杆全部读不出来。 */
  derailleurBody: {
    params: {
      color: '#ffffff',
      metalness: 0.3,
      roughness: 0.46,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '实际颜色由顶点色（alloy / steel / bright）决定，这里只负责把金属度压低。',
  },

  /* --- 链条（真实滚子链的四类零件，分开取材质才有"金属链条"的层次） -------
     外链片是链条的视觉签名：亮拉丝银钢。内外片必须留出明显明度差，否则
     内外片交替的"节"感会糊成一条银色带子。 */
  chainPlateBright: {
    params: {
      color: '#eef2f7',
      metalness: 0.38,
      roughness: 0.3,
      envMapIntensity: ENV_INTENSITY * 1.15,
    },
    note: '外链片：亮拉丝银钢。metalness 刻意远低于 1：纯金属在暗棚里只剩环境反射，链片会沉成黑豆；留出漫反射才读得出 8 字收腰轮廓。',
  },
  chainPlateDark: {
    params: {
      color: '#6b7686',
      metalness: 0.38,
      roughness: 0.46,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '内链片：深钛灰。与外链片形成明度差，内外片交替的节距节奏才读得出来。',
  },
  chainRoller: {
    params: {
      color: '#a3adba',
      metalness: 0.6,
      roughness: 0.36,
      envMapIntensity: ENV_INTENSITY,
    },
  },
  chainPin: {
    params: {
      color: '#f8fafc',
      metalness: 0.5,
      roughness: 0.24,
      envMapIntensity: ENV_INTENSITY * 1.2,
    },
    note: '销轴端面：比链片更亮更光滑，铆接圆点在每节两端才能"点亮"。',
  },

  /* --- 哑光碳纤维（硬叉 / 碳纤维件） --------------------------------------
     碳纤维件不靠金属反射，靠清漆层的高光带：一层薄 clearcoat 压在低金属度、
     中等粗糙度的基材上，才有"缎面碳"的层次。 */
  matteCarbonWeave: {
    params: {
      color: '#1c2128',
      metalness: 0.15,
      roughness: 0.42,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      envMapIntensity: ENV_INTENSITY,
    },
    note: '实际颜色由顶点色决定（partMaterial 会把 color 置白）；这里只负责把金属度压低、让清漆层去承接环境高光。',
  },

  /* --- 半透明剖视外壳（卡钳外半壳体） ------------------------------------
     默认走"廉价配方"：transparent + 低 opacity + 关 depthWrite + clearcoat。
     原因：MeshPhysicalMaterial.transmission 会触发一次额外的全场景渲染
     pass，在 L1 全车视图里开传输等于把 draw call 预算直接砍半。 */
  cutawayShellCheap: {
    params: {
      color: '#8fb6cc',
      metalness: 0.0,
      roughness: 0.12,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      side: 'DoubleSide' as const,
      envMapIntensity: ENV_INTENSITY * 1.3,
    },
    note: '配合 <Edges color="#38bdf8" threshold={20} /> 描出壳体棱线；棱线是"玻璃感"的主要来源，比透明度本身更重要。',
  },

  /* --- 半透明剖视外壳（高保真配方，仅 L2 工作台内使用） ------------------- */
  cutawayShellGlass: {
    params: {
      color: '#dff2fb',
      metalness: 0.0,
      roughness: 0.06,
      transmission: 1.0,
      thickness: 0.004,
      ior: 1.48,
      attenuationColor: '#7dd3fc',
      attenuationDistance: 0.05,
      envMapIntensity: ENV_INTENSITY * 1.4,
      side: 'DoubleSide' as const,
    },
    note: '仅在 l2Mode === true 且 L2 零件数 ≤ 20 时启用；进入 L2 前先卸载 L1 整车网格以守住 draw call 预算。',
  },
} satisfies Record<string, MaterialRecipe>

/* ==========================================================================
   3. 部件 → 材质映射（22 个 L1 + 14 个 L2）
   ========================================================================== */
export const PART_MATERIAL_MAP: Record<string, keyof typeof MATERIALS> = {
  // 1. 车架与操控
  frame_main: 'frameSatinTitanium',
  headset_assembly: 'anodizedAluminumGraphite',
  stem: 'anodizedAluminumGraphite',
  handlebar_grips: 'anodizedAluminumGraphite', // 把横；把套另建 matteCarbonRubber 子网格
  saddle: 'engineeringPolymer',
  seatpost_clamp: 'anodizedAluminumGraphite',
  // 2. 避震
  suspension_fork: 'anodizedAluminumGraphite', // 外管；内管另建 chromeStanchion 子网格
  // 3. 制动
  brake_levers_hoses: 'engineeringPolymer',
  brake_caliper_front: 'anodizedAluminumGraphite',
  brake_caliper_rear: 'anodizedAluminumGraphite',
  brake_rotor_front: 'brushedStainlessRotor',
  brake_rotor_rear: 'brushedStainlessRotor',
  // 4. 传动
  crankset_1x: 'anodizedAluminumGraphite',
  bottom_bracket: 'anodizedAluminumRaw',
  pedals: 'matteCarbonRubber',
  chain_1x: 'blackOxideSteel',
  cassette: 'blackOxideSteel',
  rear_derailleur: 'derailleurBody',
  shifter_cable: 'derailleurBody',
  // 5. 轮组
  wheel_front_rim_hub: 'anodizedAluminumGraphite',
  wheel_rear_rim_hub: 'anodizedAluminumGraphite',
  tires_tubes: 'matteCarbonRubber',

  // Stage 4 槽位变体新增部件
  fork_coil: 'anodizedAluminumGraphite', // 弹簧叉外管；内管与旋钮靠顶点色区分
  fork_rigid_carbon: 'matteCarbonWeave',
  seatpost_dropper: 'anodizedAluminumGraphite',
  dropper_remote: 'engineeringPolymer',
  wheel_front_275_qr: 'anodizedAluminumGraphite',
  wheel_rear_275_qr: 'anodizedAluminumGraphite',
  tires_tubeless: 'matteCarbonRubber',

  // L2 液压碟刹 14 零件
  'l2.brake.caliper_body_outer': 'anodizedAluminumGraphite', // 剖视时整体替换为 cutawayShell*
  'l2.brake.caliper_body_inner': 'anodizedAluminumGraphite',
  'l2.brake.piston_left': 'chromeStanchion',
  'l2.brake.piston_right': 'chromeStanchion',
  'l2.brake.piston_seal_left': 'matteCarbonRubber',
  'l2.brake.piston_seal_right': 'matteCarbonRubber',
  'l2.brake.brake_pad_left': 'brakePadFriction',
  'l2.brake.brake_pad_right': 'brakePadFriction',
  'l2.brake.pad_spreader_spring': 'anodizedAluminumRaw',
  'l2.brake.pad_retaining_pin': 'anodizedAluminumRaw',
  'l2.brake.caliper_mount_bolts': 'anodizedAluminumRaw',
  'l2.brake.brake_rotor_disc': 'brushedStainlessRotor',
  'l2.brake.rotor_fixing_bolts_6bolt': 'anodizedAluminumRaw',
  'l2.brake.bleed_port_cap': 'anodizedAluminumRaw',
  'l2.brake.banjo_hose_entry': 'anodizedAluminumRaw',

  // L2 后拨与变速 8 个独立零件（12 个 V1 子分组沿用 rear_derailleur / shifter_cable 材质）
  'l2.drivetrain.linkage_return_spring': 'derailleurBody',
  'l2.drivetrain.shifter_cover': 'cutawayShellCheap',
  'l2.drivetrain.takeup_ratchet': 'derailleurBody',
  'l2.drivetrain.release_ratchet': 'derailleurBody',
  'l2.drivetrain.cable_spool': 'derailleurBody',
  'l2.drivetrain.release_pawl': 'anodizedAluminumRaw',
  'l2.drivetrain.front_guide_cage': 'derailleurBody',
  'l2.drivetrain.front_cable_linkage': 'derailleurBody',

  // L2 无螺纹碗组 12 零件
  'l2.headset.top_cap': 'anodizedAluminumGraphite',
  'l2.headset.preload_bolt': 'anodizedAluminumRaw',
  'l2.headset.stem_clamp': 'anodizedAluminumGraphite',
  'l2.headset.spacer': 'anodizedAluminumRaw',
  'l2.headset.dust_cover': 'engineeringPolymer',
  'l2.headset.compression_ring': 'anodizedAluminumRaw',
  'l2.headset.upper_bearing': 'chromeStanchion',
  'l2.headset.upper_cup': 'anodizedAluminumRaw',
  'l2.headset.head_tube': 'frameSatinTitanium',
  'l2.headset.lower_cup': 'anodizedAluminumRaw',
  'l2.headset.lower_bearing': 'chromeStanchion',
  'l2.headset.crown_race_steerer': 'anodizedAluminumRaw',

  // L2 后花鼓与塔基 10 零件
  'l2.hub.hub_shell': 'anodizedAluminumGraphite',
  'l2.hub.axle': 'blackOxideSteel',
  'l2.hub.end_caps': 'anodizedAluminumRaw',
  'l2.hub.cartridge_bearings': 'chromeStanchion',
  'l2.hub.freehub_body': 'anodizedAluminumRaw',
  'l2.hub.pawls': 'anodizedAluminumRaw',
  'l2.hub.pawl_spring': 'chromeStanchion',
  'l2.hub.ratchet_ring': 'blackOxideSteel',
  'l2.hub.cassette_stack': 'blackOxideSteel',
  'l2.hub.lockring': 'anodizedAluminumGraphite',
  // L2 中轴牙盘 11 零件
  'l2.bb.bb_shell': 'frameSatinTitanium',
  'l2.bb.drive_cup': 'anodizedAluminumRaw',
  'l2.bb.non_drive_cup': 'anodizedAluminumRaw',
  'l2.bb.cartridge_bearings': 'chromeStanchion',
  'l2.bb.spacer': 'anodizedAluminumRaw',
  'l2.bb.inner_sleeve': 'engineeringPolymer',
  'l2.bb.drive_crank_spindle': 'anodizedAluminumSatin',
  'l2.bb.chainring': 'anodizedAluminumRaw',
  'l2.bb.left_crank': 'anodizedAluminumSatin',
  'l2.bb.preload_cap': 'anodizedAluminumRaw',
  'l2.bb.pinch_bolts': 'blackOxideSteel',

  // L2 避震前叉 10 零件
  'l2.fork.lowers_arch': 'frameSatinTitanium',
  'l2.fork.dust_seals': 'matteCarbonRubber',
  'l2.fork.foam_rings': 'engineeringPolymer',
  'l2.fork.stanchions_crown_steerer': 'anodizedAluminumSatin',
  'l2.fork.air_top_cap': 'anodizedAluminumRaw',
  'l2.fork.air_piston_shaft': 'anodizedAluminumSatin',
  'l2.fork.positive_chamber': 'airChamberVolume',
  'l2.fork.negative_chamber': 'airChamberVolume',
  'l2.fork.damper_cartridge': 'anodizedAluminumSatin',
  'l2.fork.lockout_knob': 'anodizedAluminumSatin',
}

/* ==========================================================================
   4. 三点工作室布光 + 无网络依赖的环境反射
   --------------------------------------------------------------------------
   关键点：Drei <Environment preset="studio" /> 会从 CDN 拉 HDR 文件，
   离线 / 严格 CSP / 国内网络环境下会直接白屏。必须改用 <Lightformer>
   自建环境阵列 —— 零网络请求、结果确定、可随主题调色。
   ========================================================================== */
export const LIGHTING_RIG = {
  /** 主光：唯一投射阴影的光源 */
  key: {
    type: 'directional' as const,
    color: '#ffffff',
    intensity: 2.2,
    /** 左前上方 35° 方位 / 45° 俯角 */
    position: [-2.4, 3.2, 2.6] as [number, number, number],
    castShadow: true,
    shadowMapSize: 2048,
    shadowBias: -0.0002,
    shadowNormalBias: 0.02,
    /** 阴影相机要刚好包住整车（约 1.9m × 1.2m），过大则阴影分辨率浪费 */
    shadowCamera: { left: -1.6, right: 1.6, top: 1.4, bottom: -1.4, near: 0.5, far: 9 },
  },
  /** 补光：冷色、无阴影，用来把暗部从死黑里拉出来 */
  fill: {
    type: 'directional' as const,
    color: '#bcd7ff',
    intensity: 0.55,
    position: [3.0, 1.2, 2.0] as [number, number, number],
    castShadow: false,
  },
  /** 轮廓光：后方高位冷白，负责在深色背景上勾出零件边缘 */
  rim: {
    type: 'directional' as const,
    color: '#cfe8ff',
    intensity: 1.35,
    position: [0.6, 2.6, -3.2] as [number, number, number],
    castShadow: false,
  },
  ambient: {
    type: 'ambient' as const,
    color: '#8fa3bf',
    intensity: 0.18,
  },

  /**
   * <Environment resolution={256} frames={1}> 内的 Lightformer 阵列。
   * 顶部大柔光箱负责金属高光带，两侧竖条负责拉丝件的条状反射，
   * 底部一块弱反光板避免金属下缘全黑。
   */
  lightformers: [
    { form: 'rect', intensity: 2.4, color: '#ffffff', position: [0, 5, 1], scale: [6, 3, 1], target: [0, 0, 0] },
    { form: 'rect', intensity: 1.6, color: '#dbeafe', position: [-5, 1, 2], scale: [1.2, 5, 1], target: [0, 0, 0] },
    { form: 'rect', intensity: 1.2, color: '#e2e8f0', position: [5, 1.5, -1], scale: [1.2, 4, 1], target: [0, 0, 0] },
    { form: 'rect', intensity: 0.5, color: '#94a3b8', position: [0, -3, 0], scale: [8, 4, 1], target: [0, 0, 0] },
  ],
  environment: {
    resolution: 256,
    /** 环境只烘焙一次：场景内没有会改变反射的运动物体 */
    frames: 1,
    background: false,
  },

  /** 地面接触阴影 */
  contactShadows: {
    opacity: 0.55,
    blur: 2.4,
    far: 1.2,
    resolution: 512,
    /**
     * 性能护栏：爆炸滑块拖动期间阴影每帧都在变，烘焙开销高。
     * 拖动时把 resolution 降到 256 并在 pointerup 后跑一帧 512 重烘。
     */
    resolutionWhileDragging: 256,
  },

  /** 地面基准网格（与 tokens.css 的 --bh-grid3d-* 对应） */
  grid: {
    cellSize: 0.1,
    cellThickness: 0.6,
    cellColor: '#252c38',
    sectionSize: 1.0,
    sectionThickness: 1.1,
    sectionColor: '#3d4859',
    fadeDistance: 9,
    fadeStrength: 1.4,
    infiniteGrid: true,
  },
} as const

/* ==========================================================================
   5. 交互态视觉配方
   --------------------------------------------------------------------------
   强烈建议用 Drei <Outlines>（网格法线外扩描边）实现高亮，
   不要上 EffectComposer + OutlinePass：后者需要额外渲染 pass、
   与透明剖视外壳叠加时会出现描边穿透/闪烁，且移动端帧率代价明显。
   ========================================================================== */
export const INTERACTION_STATES = {
  /** 悬停：极细冷青描边，只表达"可点" */
  hover: {
    outlines: { thickness: 0.004, color: '#7dd3fc', opacity: 0.6 },
    emissive: { color: '#38bdf8', intensity: 0.06 },
  },
  /** 选中（点击部件 / 检车清单聚焦）：标准青描边 */
  selected: {
    outlines: { thickness: 0.006, color: '#38bdf8', opacity: 1.0 },
    emissive: { color: '#38bdf8', intensity: 0.14 },
  },
  /** 当前作业目标（修车步骤 / L2 夹紧演示）：橙描边 + 呼吸自发光 */
  target: {
    outlines: { thickness: 0.007, color: '#f97316', opacity: 1.0 },
    emissive: { color: '#f97316', intensity: [0.08, 0.3] as [number, number] },
    pulseHz: 1.1,
  },
  /** 非相关部件弱化（系统隔离 / 步骤聚焦时）：幽灵态 */
  ghost: {
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    /** 幽灵件必须排到最前渲染，否则会盖住高亮件 */
    renderOrder: -1,
  },
  /** 剖视外壳：透明 + 棱线 */
  cutaway: {
    material: 'cutawayShellCheap' as const,
    edges: { color: '#38bdf8', threshold: 20 },
  },
} as const

/* ==========================================================================
   6. 性能护栏（Draw Calls ≤ 80 的落地建议）
   ========================================================================== */
export const PERF_GUARDRAILS = {
  drawCallBudget: 80,
  notes: [
    '22 个 L1 部件若各自带多个子网格（外胎/轮圈/辐条/花鼓），draw call 会轻易破百。辐条建议合并为单个 InstancedMesh 或一次性 mergeGeometry。',
    'L1 与 L2 场景互斥：进入 L2 前先 unmount L1 整车（或 visible=false），L2 14 零件独享预算。',
    '爆炸插值、活塞推进、相机飞行一律写在 useFrame 里直接改 mesh.position / material.emissiveIntensity，严禁进 React state。',
    '切换槽位变体（油压 ⇄ 线碟）时显式 dispose 被替换的 geometry / material，避免 GPU 内存泄漏。',
    'shadowMapSize 固定 2048，只让 key 光投影；fill / rim 一律 castShadow=false。',
  ],
} as const
