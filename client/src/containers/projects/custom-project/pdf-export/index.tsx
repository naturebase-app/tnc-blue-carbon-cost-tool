"use client";

import { FC, useState } from "react";

import { CustomProject as CustomProjectEntity } from "@shared/entities/custom-project.entity";
import { DownloadIcon } from "lucide-react";

import {
  downloadCustomProjectPdf,
  type CustomProjectPdfOptions,
} from "@/containers/projects/custom-project/pdf-export/report";
import { useCustomProjectFilters } from "@/containers/projects/url-store";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/use-toast";

interface CustomProjectPdfExportProps {
  data: InstanceType<typeof CustomProjectEntity>;
}

const CustomProjectPdfExport: FC<CustomProjectPdfExportProps> = ({ data }) => {
  const [{ costRangeSelector, priceType }] = useCustomProjectFilters();
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  if (!data.id) return null;

  const handleExport = async () => {
    const options: CustomProjectPdfOptions = {
      costRangeSelector,
      priceType,
    };

    setIsExporting(true);
    try {
      await downloadCustomProjectPdf(data, options);
    } catch (error) {
      console.error("Failed to export custom project PDF", error);
      toast({
        variant: "destructive",
        description: "Unable to export the project PDF.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      onClick={handleExport}
      disabled={isExporting}
    >
      <DownloadIcon className="h-4 w-4" />
      {isExporting ? "Preparing PDF..." : "Export PDF"}
    </Button>
  );
};

export default CustomProjectPdfExport;
