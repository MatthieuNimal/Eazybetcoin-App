"use client";

import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

export function PopupDebugButton() {
  const resetPopup = () => {
    localStorage.removeItem("lastChallengePopupDate");
    alert("Pop-up réinitialisée ! Rechargez la page pour la voir à nouveau.");
    window.location.reload();
  };

  return (
    <div className="fixed bottom-24 right-4 z-[9999]">
      <Button
        onClick={resetPopup}
        className="bg-purple-600 hover:bg-purple-700 text-white shadow-lg"
        size="sm"
      >
        <RotateCcw className="mr-2 h-4 w-4" />
        Reset Pop-up
      </Button>
    </div>
  );
}
