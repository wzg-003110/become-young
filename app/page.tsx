"use client";

import type React from "react";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload, Download, RotateCcw, Music } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function PhotoProcessingPage() {
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!currentFile) {
      setPreviewUrl("");
      return;
    }

    const objectUrl = URL.createObjectURL(currentFile);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [currentFile]);

  // 音乐播放控制函数
  const toggleMusic = async () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch (error) {
          console.log("播放失败:", error);
        }
      }
    }
  };

  // 将HEIC文件转换为JPG
  const convertHeicToJpg = async (file: File): Promise<File> => {
    try {
      // 动态导入heic2any以避免SSR问题
      const heic2any = (await import("heic2any")).default;

      const convertedBlob = await heic2any({
        blob: file,
        toType: "image/jpeg",
        quality: 0.9,
      });

      // heic2any可能返回Blob或Blob数组
      const blob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;

      // 创建新的File对象
      const jpgFile = new File(
        [blob],
        file.name.replace(/\.heic$/i, ".jpg"),
        { type: "image/jpeg" }
      );

      return jpgFile;
    } catch (error) {
      console.error("HEIC转换失败:", error);
      throw new Error("HEIC格式转换失败，请尝试其他格式");
    }
  };

  const handleFileSelection = async (file: File) => {
    // 检查是否是HEIC格式
    const isHeic = file.name.toLowerCase().endsWith(".heic") ||
                   file.type === "image/heic" ||
                   file.type === "image/heif";

    if (!file.type.startsWith("image/") && !isHeic) {
      toast({
        title: "格式不支持",
        description: "请上传图片格式的文件",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "文件过大",
        description: "图片大小不能超过10MB",
        variant: "destructive",
      });
      return;
    }

    // 如果是HEIC格式，先转换为JPG
    if (isHeic) {
      toast({
        title: "正在转换格式",
        description: "HEIC格式正在转换为JPG...",
      });

      try {
        const convertedFile = await convertHeicToJpg(file);
        setCurrentFile(convertedFile);
        setProcessedImage(null);

        toast({
          title: "转换成功",
          description: "HEIC已转换为JPG格式",
        });
      } catch (error) {
        toast({
          title: "转换失败",
          description: error instanceof Error ? error.message : "无法转换HEIC格式",
          variant: "destructive",
        });
      }
      return;
    }

    setCurrentFile(file);
    setProcessedImage(null);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
    event.target.value = "";
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const compressImage = async (file: File, maxDimension = 2048): Promise<File> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          // 计算新的尺寸
          let width = img.width;
          let height = img.height;

          if (width <= maxDimension && height <= maxDimension) {
            // 图片尺寸在限制内，直接返回原文件
            resolve(file);
            return;
          }

          const scale = Math.min(maxDimension / width, maxDimension / height);
          width = Math.floor(width * scale);
          height = Math.floor(height * scale);

          // 创建canvas进行压缩
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("无法创建canvas上下文"));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error("图片压缩失败"));
                return;
              }

              const compressedFile = new File([blob], file.name, {
                type: "image/jpeg",
                lastModified: Date.now(),
              });

              console.log(`图片已压缩: ${img.width}x${img.height} -> ${width}x${height}`);
              resolve(compressedFile);
            },
            "image/jpeg",
            0.85
          );
        };

        img.onerror = () => reject(new Error("图片加载失败"));
        img.src = e.target?.result as string;
      };

      reader.onerror = () => reject(new Error("文件读取失败"));
      reader.readAsDataURL(file);
    });
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(",")[1];
        if (!base64) {
          reject(new Error("无法读取图片"));
          return;
        }
        resolve(base64);
      };
      reader.onerror = () => reject(new Error("图片读取失败"));
      reader.readAsDataURL(file);
    });
  };

  const processImage = async () => {
    if (!currentFile) {
      toast({
        title: "请先上传图片",
        description: "需要先选择一张图片才能处理",
        variant: "destructive",
      });
      return;
    }

    // 开始处理时播放音乐
    if (audioRef.current && !isPlaying) {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch (error) {
        console.log("音乐播放失败:", error);
      }
    }

    setIsProcessing(true);

    try {
      // 先压缩图片
      const compressedFile = await compressImage(currentFile);
      const base64Image = await fileToBase64(compressedFile);

      const response = await fetch("/api/process-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ image: base64Image }),
      });

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => ({}));
        throw new Error(errorPayload?.error || `处理失败: ${response.status}`);
      }

      const result = await response.json();

      if (!result?.success || !result?.imageUrl) {
        throw new Error(result?.error || "处理失败，请重试");
      }

      setProcessedImage(result.imageUrl);

      toast({
        title: "已生成，可下载图片，",
        description: "联系您身边的服务人员，定制专属台历，定格美好瞬间!",
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "图片处理过程中出现错误，请重试";
      toast({
        title: "处理失败",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

    const downloadImage = async () => {
        if (!processedImage) return;

        // 检测是否为移动端
        const isMobileDevice = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

        try {
            // 移动端策略
            if (isMobileDevice) {
                // 1. 优先尝试 Web Share API（iOS 和现代 Android 都支持）
                if (navigator.share && navigator.canShare) {
                    try {
                        // 将 base64 转换为 blob
                        const response = await fetch(processedImage);
                        const blob = await response.blob();
                        const file = new File([blob], "年轻照片.jpg", {
                            type: "image/jpeg",
                        });

                        // 检查是否支持文件分享
                        if (navigator.canShare({ files: [file] })) {
                            await navigator.share({
                                files: [file],
                                title: "我的年轻照片",
                                text: "看看我变年轻后的样子！",
                            });
                            return; // 分享成功，直接返回
                        }
                    } catch (error) {
                        // 用户取消分享或不支持，继续执行降级方案
                        if (error instanceof Error && error.name === "AbortError") {
                            return; // 用户取消，静默返回
                        }
                        console.log("分享失败，使用降级方案:", error);
                    }
                }

                // 2. 降级方案：尝试使用 Blob URL 在新窗口打开
                try {
                    const response = await fetch(processedImage);
                    const blob = await response.blob();
                    const blobUrl = URL.createObjectURL(blob);

                    // 在新窗口打开
                    const newWindow = window.open(blobUrl, "_blank");

                    // 提示用户如何保存
                    toast({
                        title: "保存图片",
                        description: "请长按图片选择「保存图像」或「下载图片」",
                        duration: 5000,
                    });

                    // 清理 Blob URL
                    setTimeout(() => {
                        URL.revokeObjectURL(blobUrl);
                    }, 100);
                } catch (error) {
                    // 如果 Blob 方案也失败，直接打开 base64
                    window.open(processedImage, "_blank");
                    toast({
                        title: "保存图片",
                        description: "请长按图片选择「保存图像」",
                        duration: 5000,
                    });
                }
            } else {
                // PC 端：使用传统下载方式
                const link = document.createElement("a");
                link.href = processedImage;
                link.download = `年轻照片_${Date.now()}.jpg`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        } catch (error) {
            console.error("下载失败:", error);
            toast({
                title: "下载失败",
                description: "请稍后重试或截图保存",
                variant: "destructive",
            });
        }
    };


  const resetApp = () => {
    setCurrentFile(null);
    setPreviewUrl("");
    setProcessedImage(null);
    setIsProcessing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background Image */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url('/nature-bg.jpg')`,
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-primary/20 via-primary/10 to-primary/30" />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col min-h-screen p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 pt-4">
          <div className="flex items-center gap-2">
            <img src="/logo.png" className="w-24" />
          </div>
          
          <div className="flex items-center gap-2">
            <img src="/smalltittle.png" className="w-24 mt-4" />
          </div>
          
          {/* 音乐播放控制按钮 */}
          <div className="fixed top-8 right-6 z-20">
            <button
              onClick={toggleMusic}
              className="w-8 h-8 bg-black/40 rounded-full flex items-center justify-center hover:bg-black/30 transition-all duration-300 shadow-lg"
            >
              <Music 
                className={`w-4 h-4 text-white/50 ${isPlaying ? 'animate-spin-slow' : ''}`} 
              />
            </button>
          </div>
        </div>

        {/* Main Title */}
        <div className="flex justify-center mb-4 -mt-8">
          <img src="/tittle.png" className="w-65 -ml-4" />
        </div>

        {/* Upload Area */}
        <div className="flex-1 flex flex-col items-center justify-center max-w-md mx-auto w-full mt-4">
          <Card className="w-full aspect-square bg-card/95 backdrop-blur-sm border-2 border-dashed border-border/50 rounded-3xl p-1 mb-8">
            <div
              className="w-full h-full flex flex-col items-center justify-center cursor-pointer hover:bg-muted/50 transition-colors rounded-2xl"
              onClick={handleUploadClick}
            >
              {processedImage ? (
                <img
                  src={processedImage || "/placeholder.svg"}
                  alt="Processed"
                  className="w-full h-full object-cover rounded-2xl"
                />
              ) : previewUrl ? (
                <img
                  src={previewUrl || "/placeholder.svg"}
                  alt="Uploaded"
                  className="w-full h-full object-cover rounded-2xl"
                />
              ) : (
                <>
                  <div className="w-16 h-16 bg-accent rounded-full flex items-center justify-center mb-4">
                    <Upload className="w-8 h-8 text-accent-foreground" />
                  </div>
                  <p className="text-foreground font-medium text-lg mb-2">
                    点击上传照片
                  </p>
                 
                </>
              )}
            </div>
          </Card>

          {/* Action Button */}
          <Button
            onClick={processedImage ? downloadImage : processImage}
            disabled={isProcessing}
            className="w-full h-14 bg-gradient-to-r from-[#008C85] to-[#008C85]/80 hover:from-[#008C85]/90 hover:to-[#008C85]/70 text-white font-medium text-lg rounded-full shadow-lg mb-4"
          >
            {isProcessing ? (
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 border-2 border-accent-foreground/30 border-t-accent-foreground rounded-full animate-spin" />
                处理中...
              </div>
            ) : processedImage ? (
                <div className="flex flex-col items-center gap-1">
                    <div className="flex items-center gap-2">
                        <Download className="w-5 h-5" />
                        <p>下载图片</p>
                    </div>
                    <p className="text-[8px]">可联系您身边的服务人员，定制专属照片台历，定格美好瞬间</p>
                </div>

            ) : (
              "变年轻"
            )}
          </Button>

          {/* Reset Button */}
          {(currentFile || processedImage) && (
            <button
              onClick={resetApp}
              className="flex items-center gap-2 text-card/80 hover:text-card transition-colors text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              重新生成
            </button>
          )}
        </div>

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />
        
        {/* 背景音乐 */}
        <audio
          ref={audioRef}
          loop
          preload="auto"
        >
          <source src="/变魔法.MP3" type="audio/mpeg" />
          您的浏览器不支持音频播放。
        </audio>
      </div>
    </div>
  );
}
