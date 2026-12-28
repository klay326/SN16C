// The menus printed in the manual's menu maps, six names to a page.

const words = (s: string) => s.split(' ').map((w) => (w === '_' ? '' : w))

export const MENUS: Record<string, string[]> = {
  MODES: words('DEG RAD GRAD RECT POLAR _ SIZE QUIET CPXRE REALR _ _'),
  DISP: words('FIX SCI ENG ALL RDX. RDX,'),
  CLEAR: words('CLΣ CLP CLV CLST CLA CLX CLRG CLMEN CLLCD CLKEY CLALL _'),
  'SOLVER': [], '∫f(x)': [],
  MATRIX: words('NEWMA INVRT DET TRAN SIMQ EDIT DOT CROSS UVEC DIM INDEX EDITN STOIJ RCLIJ STOEL RCLEL PUTM GETM I+ I- J+ J- R<>R OLD FNRM RNRM RSUM DIM? _'),
  STAT: words('Σ+ SUM MEAN WMN SDEV >CFIT ALLΣ LINΣ ΣREG ΣREG? _ _'),
  CFIT: words('FCSTX FCSTY SLOPE YINT CORR >MODL'),
  MODL: words('LINF LOGF EXPF PWRF BEST _'),
  BASE: words('>A..F HEXM DECM OCTM BINM >LOGIC'),
  'A..F': [],
  LOGIC: words('AND OR XOR NOT BIT? ROTXY'),
  CONVERT: words('→DEG →RAD →HR →HMS →REC →POL IP FP RND ABS SIGN MOD'),
  FLAGS: words('SF CF FS? FC? FS?C FC?C'),
  PROB: words('COMB PERM N! GAMMA RAN SEED'),
  'PGM.FCN': words('LBL RTN INPUT VIEW XEQ >X?0 ISG DSE PSE STOP AVIEW PROMP >X?Y >TYPE MENU KEYG KEYX VARME MVAR PGMSL PGMIN GETKE BEEP TONE AGRAP PIXEL CLD END'),
  'X?0': words('X=0? X≠0? X<0? X>0? X≤0? X≥0?'),
  'X?Y': words('X=Y? X≠Y? X<Y? X>Y? X≤Y? X≥Y?'),
  TYPE: words('REAL? CPX? MAT? STR?'),
  PRINT: words('PRΣ PRSTK PRA PRX PRUSR ADV PRLCD PRV PRON PROFF _ _'),
  'TOP.FCN': words('Σ+ 1/X SQRT LOG LN XEQ Σ- Y↑X X↑2 10↑X E↑X GTO'),
  CUSTOM: [],
  CATALOG: words('>FCN >PGM >REAL >CPX >MAT _'),
  ALPHA: words('>ALPHA:ABCDE >ALPHA:FGHI >ALPHA:JKLM >ALPHA:NOPQ >ALPHA:RSTUV >ALPHA:WXYZ >ALPHA:()[]{} >ALPHA:←↑↓→ >ALPHA:=≠<>≤≥ >ALPHA:Σ∫√πμ° >ALPHA::;?!,. >ALPHA:%&#$_@'),
}
MENUS['A..F'] = words('HEXA HEXB HEXC HEXD HEXE HEXF')
