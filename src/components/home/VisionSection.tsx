"use client";
import React from "react";
import Image from "next/image";

const VisionSection = () => {
  return (
    <div className="relative mx-auto mt-10 aspect-video w-full">
      <Image
       src="https://res.cloudinary.com/dqiarwxml/image/upload/v1796038094/companyvision_fixjt7.png"
        alt="Vision Image"
        fill
        quality={80}
        sizes="100vw"
        className="object-contain rounded-3xl"
      />
    </div>
  );
};

export default VisionSection;
