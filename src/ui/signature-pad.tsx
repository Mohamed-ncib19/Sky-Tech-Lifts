"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { usePreferences } from "@/i18n/client";
import { Button, Card, HStack, Text, VStack } from "./ds";
import { FormMessages, SubmitButton, TextField } from "./fields";
import type { FormAction } from "./form-state";

// The client signs with a finger on the technician's phone. The drawing is a
// canvas (the one element no design-system component offers); it is sent as
// a PNG with the name of the person who signs. Lines are drawn in the text
// colour of the theme on a white card, so the image reads the same in print.
export function SignaturePad({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  // The canvas takes the width of its card, at the screen's pixel density.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = element.getBoundingClientRect();
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const context = element.getContext("2d");
    if (!context) return;
    context.scale(ratio, ratio);
    context.lineWidth = 2.4;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "black";
  }, []);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = event.currentTarget.getContext("2d");
    const { x, y } = point(event);
    context?.beginPath();
    context?.moveTo(x, y);
    drawing.current = true;
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    const { x, y } = point(event);
    context?.lineTo(x, y);
    context?.stroke();
    setEmpty(false);
  };
  const end = () => {
    drawing.current = false;
  };
  const clear = () => {
    const element = canvas.current;
    element?.getContext("2d")?.clearRect(0, 0, element.width, element.height);
    setEmpty(true);
  };

  return (
    <form
      action={async (formData) => {
        const element = canvas.current;
        if (!element || empty) return;
        // A white background, so the PNG is not transparent when printed.
        const copy = document.createElement("canvas");
        copy.width = element.width;
        copy.height = element.height;
        const context = copy.getContext("2d");
        if (!context) return;
        context.fillStyle = "white";
        context.fillRect(0, 0, copy.width, copy.height);
        context.drawImage(element, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) => copy.toBlob(resolve, "image/png"));
        if (!blob) return;
        formData.set("signature", new File([blob], "signature.png", { type: "image/png" }));
        formAction(formData);
      }}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="signerName" label={t("sign.name")} hint={t("sign.nameHint")} required />
        <VStack gap={2}>
          <Text weight="semibold">{t("sign.here")}</Text>
          <Card variant="muted" padding={0} className="overflow-hidden bg-white">
            <canvas
              ref={canvas}
              aria-label={t("sign.here")}
              role="img"
              className="block h-48 w-full cursor-crosshair touch-none"
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={end}
              onPointerLeave={end}
              onPointerCancel={end}
            />
          </Card>
          <HStack hAlign="between" vAlign="center" gap={2}>
            <Text type="supporting" color="secondary">
              {empty ? t("sign.empty") : t("sign.ready")}
            </Text>
            <Button label={t("sign.clear")} variant="ghost" size="sm" onClick={clear} isDisabled={empty} />
          </HStack>
        </VStack>
        <SubmitButton label={t("sign.save")} wide />
      </VStack>
    </form>
  );
}
