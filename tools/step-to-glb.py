"""STEP → GLB con OCCT nativo (cadquery-ocp), conservando el árbol del ensamble, nombres y colores.

Uso: ~/.venvs/occt/bin/python tools/step-to-glb.py entrada.step salida.glb [deflexión_mm] [Yup|Zup]
Lo llama tools/convert-assembly.mjs; la versión WebAssembly de OCCT no alcanza para el ensamble completo.
"""
import sys
import time

from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.IFSelect import IFSelect_RetDone
from OCP.Message import Message_ProgressRange
from OCP.RWGltf import RWGltf_CafWriter
from OCP.RWMesh import RWMesh_CoordinateSystem
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TCollection import TCollection_AsciiString, TCollection_ExtendedString
from OCP.collections import IndexedDataMap_TCollection_AsciiString_TCollection_AsciiString as FileInfo
from OCP.collections import Sequence_TDF_Label as TDF_LabelSequence
from OCP.TDocStd import TDocStd_Document
from OCP.XCAFDoc import XCAFDoc_DocumentTool

src, dst = sys.argv[1], sys.argv[2]
deflection = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
up = sys.argv[4] if len(sys.argv) > 4 else "Zup"
t0 = time.time()

doc = TDocStd_Document(TCollection_ExtendedString("XmlXCAF"))
reader = STEPCAFControl_Reader()
reader.SetNameMode(True)
reader.SetColorMode(True)
reader.SetLayerMode(False)
if reader.ReadFile(src) != IFSelect_RetDone:
    sys.exit(f"No se pudo leer {src}")
if not reader.Transfer(doc):
    sys.exit("Falló la transferencia del STEP")
print(f"Leído en {time.time() - t0:.0f} s", flush=True)

shapes = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
free = TDF_LabelSequence()
shapes.GetFreeShapes(free)
for i in range(1, free.Length() + 1):
    shape = shapes.GetShape_s(free.Value(i))
    # deflexión lineal en mm, angular 0.5 rad, en paralelo.
    BRepMesh_IncrementalMesh(shape, deflection, False, 0.5, True)
print(f"Teselado en {time.time() - t0:.0f} s", flush=True)

writer = RWGltf_CafWriter(TCollection_AsciiString(dst), True)
cs = getattr(RWMesh_CoordinateSystem, f"RWMesh_CoordinateSystem_{up}")
writer.ChangeCoordinateSystemConverter().SetInputCoordinateSystem(cs)
writer.ChangeCoordinateSystemConverter().SetInputLengthUnit(0.001)
writer.SetMergeFaces(True)
if not writer.Perform(doc, FileInfo(), Message_ProgressRange()):
    sys.exit("Falló la escritura del glTF")
print(f"Escrito {dst} en {time.time() - t0:.0f} s", flush=True)
